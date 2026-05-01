const { app, BrowserWindow, ipcMain, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const net = require("node:net");

const isDev = !app.isPackaged;

/** Carpeta de datos de usuario: …/JASI POS/jasi/ */
function getLocalDataDir() {
  return path.join(app.getPath("userData"), "jasi");
}

function getSqliteDbPath() {
  return path.join(getLocalDataDir(), "jasi-local.sqlite");
}

function ensureLocalDataDir() {
  const dir = getLocalDataDir();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getIconPath() {
  return path.join(__dirname, "..", "build", "icon.png");
}

let splashWindow = null;
let mainWindow = null;

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 520,
    height: 340,
    frame: false,
    transparent: false,
    resizable: false,
    movable: true,
    center: true,
    show: true,
    alwaysOnTop: true,
    backgroundColor: "#0f172a",
    webPreferences: {
      sandbox: true
    }
  });
  splashWindow.loadFile(path.join(__dirname, "splash.html"));
}

function closeSplash() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.close();
  }
  splashWindow = null;
}

function createMainWindow() {
  const icon = fs.existsSync(getIconPath()) ? getIconPath() : undefined;

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    icon,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (isDev) {
    mainWindow.loadURL("http://localhost:5173");
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  const finishSplash = () => {
    closeSplash();
  };

  mainWindow.webContents.once("did-finish-load", () => {
    finishSplash();
  });

  setTimeout(() => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      finishSplash();
    }
  }, 12_000);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("healthcheck", async () => "ok");

ipcMain.handle("electron-meta", async () => ({
  isPackaged: app.isPackaged,
  userData: app.getPath("userData"),
  localDataDir: getLocalDataDir(),
  sqlitePath: getSqliteDbPath(),
  appVersion: app.getVersion()
}));

ipcMain.handle("sqlite-read", async () => {
  const dbPath = getSqliteDbPath();
  if (!fs.existsSync(dbPath)) {
    return null;
  }
  return fs.readFileSync(dbPath);
});

/**
 * Ticket térmico: ventana efímera UTF-8 + impresión (silent cuando silent !== false).
 * El HTML ya incluye `<meta charset utf-8">` para RD$, €, ñ…
 */
ipcMain.handle("electron-print-html", async (_event, opts) => {
  const html = typeof opts?.html === "string" ? opts.html : "";
  const silent = opts?.silent !== false;
  if (!html.trim()) throw new Error("HTML de impresión vacío");

  return await new Promise((resolve, reject) => {
    const printWindow = new BrowserWindow({
      width: Math.round((80 / 25.4) * 96 * 2),
      height: 2600,
      show: false,
      webPreferences: {
        sandbox: true
      }
    });

    printWindow.once("closed", () => {});
    printWindow.webContents.once("did-fail-load", (_evt, code, desc) => {
      printWindow.destroy();
      reject(new Error(desc || String(code)));
    });

    printWindow.webContents.once("did-finish-load", () => {
      setTimeout(() => {
        printWindow.webContents.print(
          {
            silent,
            printBackground: true,
            ...(typeof opts.deviceName === "string" && opts.deviceName.trim()
              ? { deviceName: opts.deviceName.trim() }
              : {})
          },
          (success, failureReason) => {
            printWindow.destroy();
            if (success) resolve({ ok: true });
            else reject(new Error(String(failureReason || "Fallo de impresión")));
          }
        );
      }, 180);
    });

    try {
      const url = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
      printWindow.loadURL(url);
    } catch (e) {
      printWindow.destroy();
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
});

/**
 * Pulso ESC/POS vía térmica en red (puerto típico 9100 raw).
 */
ipcMain.handle("electron-send-tcp-bytes", async (_event, opts) => {
  const host = typeof opts?.host === "string" ? opts.host.trim() : "";
  const port =
    typeof opts?.port === "number" && Number.isFinite(opts.port) && opts.port > 0 ? Math.floor(opts.port) : 9100;
  const arr = Array.isArray(opts?.payload) ? opts.payload : [];
  const buf = Buffer.from(arr.map((x) => (typeof x === "number" ? x & 0xff : 0)));
  if (!host) throw new Error("Define la IP de la impresora térmica (host).");
  if (buf.length === 0) throw new Error("Payload vacío");

  await new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port }, () => {
      socket.write(buf, () => {
        socket.end();
        resolve();
      });
    });
    socket.setTimeout(8000);
    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error("Timeout enviando a la impresora"));
    });
    socket.on("error", (err) => reject(err instanceof Error ? err : new Error(String(err))));
  });
  return { ok: true, bytesSent: buf.length };
});

ipcMain.handle("sqlite-write", async (_event, payload) => {
  ensureLocalDataDir();
  const dbPath = getSqliteDbPath();
  let buf;
  if (Buffer.isBuffer(payload)) {
    buf = payload;
  } else if (payload instanceof Uint8Array) {
    buf = Buffer.from(payload);
  } else if (payload && typeof payload === "object" && payload.type === "Buffer" && Array.isArray(payload.data)) {
    buf = Buffer.from(payload.data);
  } else if (payload instanceof ArrayBuffer) {
    buf = Buffer.from(new Uint8Array(payload));
  } else {
    buf = Buffer.from([]);
  }
  fs.writeFileSync(dbPath, buf);
  return true;
});

function setupAutoUpdater() {
  if (isDev) return;
  try {
    const { autoUpdater } = require("electron-updater");
    autoUpdater.autoDownload = false;
    const override = process.env.JASI_UPDATE_BASE_URL || process.env.JASI_UPDATES_URL;
    if (override && typeof override === "string" && override.startsWith("http")) {
      autoUpdater.setFeedURL({ provider: "generic", url: override.replace(/\/$/, "") });
    }
    autoUpdater.on("error", () => {
      /* 404 sin releases publicados: ignorar */
    });
    autoUpdater.on("update-available", (info) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("jasi-update-available", {
          version: info.version,
          releaseDate: info.releaseDate
        });
      }
    });
    void autoUpdater.checkForUpdates().catch(() => undefined);
  } catch {
    /* electron-updater no disponible */
  }
}

app.whenReady().then(() => {
  ensureLocalDataDir();
  if (process.platform === "win32") {
    app.setAppUserModelId("com.jasicorporations.pos");
  }

  createSplashWindow();
  createMainWindow();
  setupAutoUpdater();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createSplashWindow();
      createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
