"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/AppShell";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getAuthRedirectUrl } from "@/lib/app-url";
import { formatAuthError } from "@/lib/auth-errors";
import { fieldClass, inputClass, labelClass, submitClass } from "../login/LoginForm";

export default function RecuperarPage() {
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || !isSupabaseConfigured()) return;
    setLoading(true);
    setError("");
    const { error: err } = await createClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getAuthRedirectUrl("/auth/callback?next=/nueva-clave"),
    });
    setLoading(false);
    if (err) return setError(formatAuthError(err.message));
    setEnviado(true);
  };

  return (
    <AuthShell title="Recuperar contraseña" subtitle="Te enviamos un enlace para crear una nueva">
      {enviado ? (
        // No decimos si el correo existe: evita que alguien averigue quien tiene cuenta.
        <p role="status" className="text-white/90">
          Si <strong>{email.trim()}</strong> tiene cuenta, en unos minutos te llega un correo con el enlace. Revisa
          también la carpeta de spam.
        </p>
      ) : (
        <form onSubmit={enviar}>
          <label className={fieldClass}>
            <span className={labelClass}>Correo electrónico</span>
            <input
              className={inputClass}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operador@piscina.com"
              required
            />
          </label>
          {error ? <p role="alert" className="mb-4 text-sm text-[#ffd0d0]">{error}</p> : null}
          <button type="submit" className={submitClass} disabled={loading}>
            {loading ? "Enviando..." : "Enviar enlace"}
          </button>
        </form>
      )}
      <p className="mt-5 text-center text-sm text-white/80">
        <Link href="/login" className="font-bold text-white underline underline-offset-4 hover:text-[#48b4e4]">
          Volver a iniciar sesión
        </Link>
      </p>
    </AuthShell>
  );
}
