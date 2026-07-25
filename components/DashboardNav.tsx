"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const navigation = [
  { href: "/painel", label: "Visão geral", icon: "⌂" },
  { href: "/painel#agenda", label: "Agenda", icon: "□" },
  { href: "/painel#agenda", label: "Clientes", icon: "◎" },
  { href: "/painel/galeria", label: "Galeria", icon: "▧" },
  { href: "/painel/equipe", label: "Equipe", icon: "♟" },
];

export function DashboardNav() {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    const supabase = getSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <aside className="dashboard-nav">
      <BrandMark />
      <nav aria-label="Navegação do painel">
        {navigation.map((item, index) => {
          const active =
            index === 0
              ? pathname === "/painel"
              : item.href !== "/painel#agenda" &&
                pathname.startsWith(item.href);

          return (
            <Link
              className={active ? "is-active" : ""}
              href={item.href}
              key={`${item.href}-${item.label}`}
            >
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="dashboard-nav__footer">
        <Link href="/">↗ Ver site</Link>
        <button type="button" onClick={signOut}>
          Sair
        </button>
      </div>
    </aside>
  );
}
