"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type ProfileAccess = {
  role: "customer" | "barber" | "owner";
  active: boolean;
};

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const supabase = getSupabaseBrowserClient();

      if (!supabase) {
        router.push("/painel");
        return;
      }

      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (signInError || !data.user) {
        throw new Error("E-mail ou senha incorretos.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, active")
        .eq("id", data.user.id)
        .single();

      if (profileError || !profile) {
        await supabase.auth.signOut();
        throw new Error("Não foi possível localizar o perfil desta conta.");
      }

      const access = profile as ProfileAccess;
      if (!access.active || !["barber", "owner"].includes(access.role)) {
        await supabase.auth.signOut();
        throw new Error("Esta área é exclusiva para a equipe da barbearia.");
      }

      router.replace("/painel");
      router.refresh();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Não foi possível entrar.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function resetPassword() {
    setError("");
    setMessage("");

    if (!email.trim()) {
      setError("Digite seu e-mail antes de solicitar uma nova senha.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setMessage("A recuperação será ativada quando o Supabase for configurado.");
      return;
    }

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo: `${window.location.origin}/login` },
    );

    if (resetError) {
      setError("Não foi possível enviar o e-mail de recuperação.");
      return;
    }

    setMessage("Enviamos as instruções de recuperação para o seu e-mail.");
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <div className="login-heading">
        <p className="eyebrow eyebrow--dark">
          <span /> Área da equipe
        </p>
        <h1>Bem-vindo.</h1>
        <p>Entre com o acesso criado pelo proprietário da barbearia.</p>
      </div>

      <label className="field">
        <span>E-mail</span>
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          placeholder="seu@email.com"
          required
        />
      </label>

      <label className="field">
        <span>Senha</span>
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          placeholder="Sua senha"
          required
        />
      </label>

      <div className="login-options">
        <label>
          <input type="checkbox" defaultChecked /> Manter conectado
        </label>
        <button className="login-reset" type="button" onClick={resetPassword}>
          Esqueci minha senha
        </button>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="form-message" role="status">
          {message}
        </p>
      )}

      <button
        className="button button--dark button--full"
        type="submit"
        disabled={loading}
      >
        {loading ? "Entrando..." : "Entrar no painel"}
      </button>

      <small className="demo-hint">
        Seu acesso e seus dados são protegidos pelo Supabase.
      </small>
    </form>
  );
}
