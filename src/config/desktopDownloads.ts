/** Repositorio público donde se publican los instaladores (GitHub Releases). */
export const DESKTOP_RELEASES_GITHUB_REPO = "jasicorporations-art/jasi-pos";

export const desktopReleasesPageUrl = `https://github.com/${DESKTOP_RELEASES_GITHUB_REPO}/releases`;

/**
 * Descarga directa del último release si el asset tiene siempre el mismo nombre
 * (ver `artifactName` en package.json → electron-builder).
 */
export const desktopLatestWindowsUrl = `https://github.com/${DESKTOP_RELEASES_GITHUB_REPO}/releases/latest/download/JASI-POS-Windows-setup.exe`;

export const desktopLatestMacDmgUrl = `https://github.com/${DESKTOP_RELEASES_GITHUB_REPO}/releases/latest/download/JASI-POS-mac.dmg`;

export const desktopLatestMacZipUrl = `https://github.com/${DESKTOP_RELEASES_GITHUB_REPO}/releases/latest/download/JASI-POS-mac.zip`;

/** Opcional: URLs absolutas para sobreescribir sin tocar código (Vite). */
export function resolveDesktopDownloadUrls() {
  const win = import.meta.env.VITE_DESKTOP_WIN_URL?.trim() || desktopLatestWindowsUrl;
  const macDmg = import.meta.env.VITE_DESKTOP_MAC_DMG_URL?.trim() || desktopLatestMacDmgUrl;
  const macZip = import.meta.env.VITE_DESKTOP_MAC_ZIP_URL?.trim() || desktopLatestMacZipUrl;
  const releases = import.meta.env.VITE_DESKTOP_RELEASES_URL?.trim() || desktopReleasesPageUrl;
  return { win, macDmg, macZip, releases };
}
