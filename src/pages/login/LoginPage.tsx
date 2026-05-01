import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/modules/auth/useAuth";

export function LoginPage() {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      setLoading(true);
      setError("");
      await signIn(email, password);
      navigate("/pos");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de autenticación");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
      <form className="w-full max-w-sm space-y-4 rounded-xl bg-slate-900 p-6" onSubmit={handleSubmit}>
        <h1 className="text-xl font-semibold">Jasi POS Login</h1>
        <input
          className="w-full rounded border border-slate-700 bg-slate-800 p-2"
          type="email"
          placeholder="correo@empresa.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className="w-full rounded border border-slate-700 bg-slate-800 p-2"
          type="password"
          placeholder="Contraseña"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button className="w-full rounded bg-emerald-600 p-2 font-semibold" disabled={loading} type="submit">
          {loading ? "Ingresando..." : "Ingresar"}
        </button>
        <p className="text-sm text-slate-400">
          ¿No tienes cuenta? <Link className="text-blue-400" to="/register">Crear cuenta</Link>
        </p>
        <p className="text-center text-xs text-slate-500">
          <Link className="text-blue-400/90 hover:text-blue-400 hover:underline" to="/download">
            Descargar aplicación para Windows o Mac
          </Link>
        </p>
      </form>
    </main>
  );
}
