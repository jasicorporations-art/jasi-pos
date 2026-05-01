/**
 * URL pública de esta app para enlaces de Supabase Auth (confirmación email, recuperación, etc.).
 * En producción configurá `VITE_APP_URL` igual al dominio canónico (ej. https://tu-pos.vercel.app).
 * Sin eso se usa `window.location.origin` (vale en local y preview si coincide con Redirect URLs).
 */
export function getPublicAppOrigin(): string {
  const fromEnv = typeof import.meta.env.VITE_APP_URL === "string" ? import.meta.env.VITE_APP_URL.trim() : "";
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  if (typeof window !== "undefined" && window.location?.origin && window.location.origin !== "null") {
    return window.location.origin.replace(/\/$/, "");
  }
  return "";
}

/** Destino después de clic en el correo (debe estar en Redirect URLs del proyecto Supabase). */
export function getAuthEmailRedirectTo(): string {
  const origin = getPublicAppOrigin();
  const path = "/auth/callback";
  return origin ? `${origin}${path}` : path;
}
