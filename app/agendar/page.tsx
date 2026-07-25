import Link from "next/link";
import { BookingWizard } from "@/components/BookingWizard";
import { BrandMark } from "@/components/BrandMark";

export default function BookingPage() {
  return (
    <main className="booking-page">
      <header className="booking-topbar">
        <BrandMark />
        <Link href="/">← Voltar para o site</Link>
      </header>
      <BookingWizard />
    </main>
  );
}
