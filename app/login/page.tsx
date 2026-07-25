import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { LoginForm } from "@/components/LoginForm";

export default function LoginPage() {
  return (
    <main className="login-page">
      <section className="login-visual">
        <BrandMark />
        <div>
          <p className="eyebrow"><span /> Gestão simples</p>
          <h2>Sua barbearia<br /><em>sob controle.</em></h2>
          <p>Agenda, clientes e faturamento atualizados em um só lugar.</p>
        </div>
        <small>Elgélio Barber Shop · Painel seguro</small>
      </section>
      <section className="login-content">
        <Link className="login-back" href="/">← Voltar ao site</Link>
        <LoginForm />
      </section>
    </main>
  );
}
