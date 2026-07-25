import { DashboardNav } from "@/components/DashboardNav";

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return <main className="dashboard-shell"><DashboardNav />{children}</main>;
}
