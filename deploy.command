#!/bin/bash
# Doble clic en macOS: ejecutar en Terminal. Requiere Node/npm y cuenta Vercel.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

if [[ ! -d ".git" ]]; then
  echo "==> Aviso: no hay carpeta .git. El CLI de Vercel subiría node_modules y release/ (cientos de MB) y suele fallar por TLS."
  if [[ ! -f ".vercelignore" ]]; then
    echo "Error: crea .vercelignore o inicializa Git (git init) antes de desplegar."
    exit 1
  fi
  echo "    Se usará .vercelignore — el tamaño de subida debería ser pequeño (solo código)."
fi

echo "==> JASI deploy.command: build + deploy Vercel"

if ! command -v npm >/dev/null 2>&1; then
  echo "Error: npm no está instalado."
  exit 1
fi

VERCEL_PROJECT_NAME="${VERCEL_PROJECT_NAME:-jasi-supermarket-pos}"
WHOAMI_TIMEOUT_SEC="${VERCEL_WHOAMI_TIMEOUT:-60}"

# Usa CLI global si existe (rápido); si no, npx --yes evita el prompt "Need to install?"
vc() {
  if command -v vercel >/dev/null 2>&1; then
    vercel "$@"
  else
    npx --yes vercel "$@"
  fi
}

run_with_timeout() {
  local max=$1
  shift
  "$@" &
  local pid=$!
  local elapsed=0
  while kill -0 "$pid" 2>/dev/null; do
    if ((elapsed >= max)); then
      echo ""
      echo "Error: tiempo excedido (${max}s) en: $*"
      echo "  · Comprueba conexión a internet, VPN o firewall."
      echo "  · Si es la primera vez, npx descarga Vercel; prueba de nuevo o instala: npm i -g vercel"
      kill "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
      return 124
    fi
    sleep 1
    elapsed=$((elapsed + 1))
    if ((elapsed > 0 && elapsed % 10 == 0)); then
      echo -n "."
    fi
  done
  wait "$pid"
}

if [[ ! -f ".env" ]]; then
  echo "Error: falta .env con VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY."
  exit 1
fi

echo "==> Verificando sesión en Vercel (máx ${WHOAMI_TIMEOUT_SEC}s; la primera vez puede tardar al descargar el CLI)"
echo -n "    "
if ! run_with_timeout "$WHOAMI_TIMEOUT_SEC" vc whoami >/dev/null 2>&1; then
  echo ""
  echo "==> No hay sesión válida o falló la verificación. Iniciando login (sigue las instrucciones en el navegador)..."
  vc login
fi
echo ""
echo "==> Sesión Vercel lista. Continuando…"

if [[ ! -d ".vercel" ]]; then
  echo "==> Proyecto no vinculado. Vinculando con nombre: $VERCEL_PROJECT_NAME"
  vc link --yes --project "$VERCEL_PROJECT_NAME"
fi

echo "==> Instalando dependencias"
npm install

echo "==> Compilando"
npm run build

echo "==> Sincronizando entorno de producción"
vc pull --yes --environment=production

echo "==> Recordatorio Vercel (frontend)"
echo "    El sitio necesita VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el proyecto de Vercel"
echo "    (Settings → Environment Variables → Production). Sin ellas, el build en la nube queda sin Supabase."
echo "    Recomendado: VITE_APP_URL=https://tu-dominio (URL de esta app) para enlaces del correo de Auth."
echo "    Supabase → Authentication → URL: añadí en Redirect URLs: https://tu-dominio/auth/callback"
echo "    Tras añadirlas o cambiarlas: redeploy para recompilar."

echo "==> Desplegando en producción"
# Mitiga fallos TLS intermitentes en algunas redes macOS (IPv6/IPv4). Desactiva con VERCEL_DEPLOY_IPV4_FIRST=0
if [[ "${VERCEL_DEPLOY_IPV4_FIRST:-1}" == "1" ]]; then
  export NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--dns-result-order=ipv4first"
fi

MAX_RETRIES=6
RETRY_DELAY_SECONDS=5
DEPLOY_OK=0
DEPLOY_LOG="$(mktemp -t jasi-vercel-deploy.XXXXXX)"
cleanup_deploy_log() { rm -f "$DEPLOY_LOG" 2>/dev/null || true; }
trap cleanup_deploy_log EXIT

for ((attempt=1; attempt<=MAX_RETRIES; attempt++)); do
  echo "==> Intento de deploy $attempt/$MAX_RETRIES"
  set +e
  vc deploy --prod --yes 2>&1 | tee "$DEPLOY_LOG"
  deploy_rc=${PIPESTATUS[0]}
  set -e
  if [[ "$deploy_rc" -eq 0 ]]; then
    DEPLOY_OK=1
    break
  fi
  if grep -qE 'bad record mac|SSL alert number 20|0A0003FC' "$DEPLOY_LOG" 2>/dev/null; then
    echo ""
    echo "==> Fallo TLS (bad record mac) al subir archivos a api.vercel.com — suele ser la red o el equipo, no el código:"
    echo "    · Desactiva VPN y antivirus con inspección HTTPS / MITM corporativo."
    echo "    · Prueba cable Ethernet, otra Wi‑Fi, o hotspot (descarta Wi‑Fi inestable)."
    echo "    · Node reciente + CLI: nvm install --lts && npm i -g vercel@latest"
    echo "    · Si sigue fallando: en Vercel conecta el repo a GitHub y deja que el deploy sea en la nube (sin CLI local)."
    echo ""
  fi
  if [[ "$attempt" -lt "$MAX_RETRIES" ]]; then
    delay=$((RETRY_DELAY_SECONDS * attempt))
    echo "==> Falló intento $attempt. Reintentando en ${delay}s..."
    sleep "$delay"
  fi
done

if [[ "$DEPLOY_OK" -ne 1 ]]; then
  echo "Error: no se pudo completar deploy después de $MAX_RETRIES intentos."
  echo "Sugerencia: desactiva VPN/proxy, prueba otra red o deploy desde GitHub integrado en Vercel."
  exit 1
fi

echo "==> Deploy completado."
read -r -p "Presiona Enter para cerrar..."
