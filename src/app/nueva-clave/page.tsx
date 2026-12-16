"use client";

import { useState } from "react";
import { AuthShell } from "@/components/AppShell";
import { createClient } from "@/lib/supabase/client";
import { formatAuthError } from "@/lib/auth-errors";
import { fieldClass, inputClass, labelClass, submitClass } from "../login/LoginForm";

/** Llega aqui desde el enlace del correo de recuperacion (ya con sesion abierta por /auth/callback). */
export default function NuevaClavePage() {
  const [clave, setClave] = useState("");
  const [repetir, setRepetir] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (clave.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    if (clave !== repetir) return setError("Las dos contraseñas no coinciden.");
    setLoading(true);
    setError("");
    const { error: err } = await createClient().auth.updateUser({ password: clave });
    if (err) {
      setLoading(false);
      return setError(formatAuthError(err.message));
    }
    window.location.replace("/");
  };

  return (
    <AuthShell title="Nueva contraseña" subtitle="Escribe la contraseña que vas a usar desde ahora">
      <form onSubmit={guardar}>
        <label className={fieldClass}>
          <span className={labelClass}>Nueva contraseña</span>
          <input
            className={inputClass}
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            required
          />
        </label>
        <label className={fieldClass}>
          <span className={labelClass}>Repite la contraseña</span>
          <input
            className={inputClass}
            type="password"
            autoComplete="new-password"
            value={repetir}
            onChange={(e) => setRepetir(e.target.value)}
            required
          />
        </label>
        {error ? <p role="alert" className="mb-4 text-sm text-[#ffd0d0]">{error}</p> : null}
        <button type="submit" className={submitClass} disabled={loading}>
          {loading ? "Guardando..." : "Guardar contraseña"}
        </button>
      </form>
    </AuthShell>
  );
}
