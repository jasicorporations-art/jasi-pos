import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";

/** Supabase redirige aquí tras confirmar correo / magic link; intercambia `code` (PKCE) y deja sesión lista. */
export function AuthCallbackPage() {
  const navigate = useNavigate();
  const [message, setMessage] = useState("Completando acceso desde el correo…");

  useEffect(() => {
    let alive = true;

    (async () => {
      const url = new URL(window.location.href);
      const oauthError = url.searchParams.get("error_description") ?? url.searchParams.get("error");
      if (oauthError) {
        if (!alive) return;
        setMessage(oauthError);
        return;
      }

      const code = url.searchParams.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          if (!alive) return;
          setMessage(error.message);
          return;
        }
      }

      let { data: sessionWrap, error: sessionErr } = await supabase.auth.getSession();
      if (
        !sessionWrap.session &&
        typeof window.location.hash === "string" &&
        window.location.hash.length > 1
      ) {
        await new Promise((r) => setTimeout(r, 150));
        ({ data: sessionWrap, error: sessionErr } = await supabase.auth.getSession());
      }

      if (window.location.search || window.location.hash) {
        window.history.replaceState({}, "", url.pathname);
      }

      if (!alive) return;

      if (sessionErr) {
        setMessage(sessionErr.message);
        return;
      }

      if (sessionWrap.session) {
        navigate("/inventory", { replace: true });
        return;
      }

      await new Promise((r) => setTimeout(r, 200));
      const again = await supabase.auth.getSession();
      if (!alive) return;
      if (again.data.session) {
        navigate("/inventory", { replace: true });
      } else {
        setMessage("No se pudo iniciar sesión desde el enlace. Probá iniciar sesión con correo y contraseña.");
      }
    })();

    return () => {
      alive = false;
    };
  }, [navigate]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 text-center text-slate-100">
      <p className="max-w-md text-sm">{message}</p>
      <Link className="mt-6 text-sm text-blue-400 hover:underline" to="/login">
        Ir a iniciar sesión
      </Link>
    </main>
  );
}
