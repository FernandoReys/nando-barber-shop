import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Elgélio Barber Shop | Agendamento online",
  description:
    "Escolha seu barbeiro, selecione o serviço e agende seu horário em poucos passos.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
