import { MercadoPagoConfig, Preference } from "mercadopago";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { DEPOSIT_AMOUNT_BRL, DEPOSIT_CURRENCY } from "@/lib/payments";

// O cliente só pode dizer QUAL agendamento está pagando — nunca QUANTO.
// O valor cobrado (o sinal) é sempre decidido pelo servidor.
const paymentSchema = z.object({
  appointmentId: z.string().min(1),
  email: z.string().email().optional().or(z.literal("")),
});

type AppointmentRow = {
  id: string;
  status: string;
  payment_status: string;
  customer_email: string | null;
  barber: { profile: { full_name: string } | { full_name: string }[] | null } | { profile: { full_name: string } | { full_name: string }[] | null }[] | null;
  service: { name: string } | { name: string }[] | null;
};

function firstOrValue<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

export async function POST(request: Request) {
  const parsed = paymentSchema.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json({ error: "Dados de pagamento inválidos." }, { status: 400 });
  }

  const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  const supabase = getSupabaseAdmin();

  if (!accessToken || !supabase) {
    return Response.json({ demo: true });
  }

  const { appointmentId, email } = parsed.data;

  const { data, error } = await supabase
    .from("appointments")
    .select(
      `
        id,
        status,
        payment_status,
        customer_email,
        service:services ( name ),
        barber:barbers ( profile:profiles ( full_name ) )
      `,
    )
    .eq("id", appointmentId)
    .maybeSingle();

  if (error || !data) {
    return Response.json({ error: "Agendamento não encontrado." }, { status: 404 });
  }

  const appointment = data as unknown as AppointmentRow;

  if (appointment.status === "canceled") {
    return Response.json({ error: "Esse agendamento foi cancelado." }, { status: 409 });
  }

  if (appointment.payment_status === "paid") {
    return Response.json({ error: "O sinal desse agendamento já foi pago." }, { status: 409 });
  }

  const service = firstOrValue(appointment.service);
  const barber = firstOrValue(appointment.barber);
  const barberProfile = barber ? firstOrValue(barber.profile) : null;

  const title = `Sinal — ${service?.name ?? "Agendamento"}${
    barberProfile?.full_name ? ` com ${barberProfile.full_name}` : ""
  }`;

  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const client = new MercadoPagoConfig({ accessToken });
  const preference = new Preference(client);

  const payerEmail = email || appointment.customer_email || undefined;

  const created = await preference.create({
    body: {
      external_reference: appointment.id,
      items: [
        {
          id: appointment.id,
          title,
          quantity: 1,
          // Valor fixo definido no servidor — nunca vem do cliente.
          unit_price: DEPOSIT_AMOUNT_BRL,
          currency_id: DEPOSIT_CURRENCY,
        },
      ],
      payer: payerEmail ? { email: payerEmail } : undefined,
      back_urls: {
        success: `${origin}/agendar?pagamento=sucesso`,
        pending: `${origin}/agendar?pagamento=pendente`,
        failure: `${origin}/agendar?pagamento=falhou`,
      },
      auto_return: "approved",
      notification_url: `${origin}/api/payments/webhook`,
    },
  });

  return Response.json({ checkoutUrl: created.init_point });
}
