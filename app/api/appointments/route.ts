import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendAppointmentWhatsApp } from "@/lib/whatsapp";

const bookingSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(8).max(24),
  customerEmail: z.string().email().optional().or(z.literal("")),
  barberId: z.string().min(1),
  serviceId: z.string().min(1),
  startsAt: z.string().datetime(),
});

export async function POST(request: Request) {
  const parsed = bookingSchema.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json({ error: "Confira os dados do agendamento." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return Response.json({ id: `ELG-${Date.now().toString().slice(-6)}`, demo: true }, { status: 201 });
  }

  const input = parsed.data;
  const { data: service, error: serviceError } = await supabase
    .from("services")
    .select("id, duration_minutes, price")
    .eq("id", input.serviceId)
    .eq("active", true)
    .single();

  if (serviceError || !service) {
    return Response.json({ error: "Serviço não encontrado." }, { status: 404 });
  }

  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(startsAt.getTime() + service.duration_minutes * 60_000);
  const { data: conflict } = await supabase
    .from("appointments")
    .select("id")
    .eq("barber_id", input.barberId)
    .lt("starts_at", endsAt.toISOString())
    .gt("ends_at", startsAt.toISOString())
    .in("status", ["pending", "confirmed"])
    .maybeSingle();

  if (conflict) {
    return Response.json({ error: "Esse horário acabou de ser reservado. Escolha outro." }, { status: 409 });
  }

  const { data: appointment, error } = await supabase
    .from("appointments")
    .insert({
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      customer_email: input.customerEmail || null,
      barber_id: input.barberId,
      service_id: input.serviceId,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      total_price: service.price,
      status: "pending",
      payment_status: "pending",
    })
    .select("id")
    .single();

  if (error || !appointment) {
    return Response.json({ error: "Não foi possível salvar o agendamento." }, { status: 500 });
  }

  const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(startsAt);
  const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(startsAt);
  try {
    await sendAppointmentWhatsApp({ phone: input.customerPhone, customerName: input.customerName, date, time });
  } catch (notificationError) {
    console.error(notificationError);
  }

  return Response.json({ id: appointment.id }, { status: 201 });
}
