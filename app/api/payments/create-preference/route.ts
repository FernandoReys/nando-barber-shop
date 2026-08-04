import { MercadoPagoConfig, Preference } from "mercadopago";
import { z } from "zod";

import { DEPOSIT_AMOUNT_BRL, DEPOSIT_CURRENCY } from "@/lib/payments";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const paymentSchema = z.object({
  appointmentId: z.string().trim().min(1, "Agendamento inválido."),
});

type ProfileRelation = {
  full_name: string;
};

type BarberRelation = {
  profile: ProfileRelation | ProfileRelation[] | null;
};

type ServiceRelation = {
  name: string;
};

type AppointmentRow = {
  id: string;
  status: string;
  payment_status: string;
  service: ServiceRelation | ServiceRelation[] | null;
  barber: BarberRelation | BarberRelation[] | null;
};

function firstOrValue<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value;
}

function getApplicationUrl(request: Request): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL
    ?.trim()
    .replace(/\/+$/, "");

  if (configuredUrl) {
    return new URL(configuredUrl).origin;
  }

  return new URL(request.url).origin;
}

export async function POST(request: Request) {
  try {
    const parsed = paymentSchema.safeParse(await request.json());

    if (!parsed.success) {
      return Response.json(
        { error: "Dados de pagamento inválidos." },
        { status: 400 },
      );
    }

    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
    const supabase = getSupabaseAdmin();

    if (!accessToken) {
      return Response.json(
        { error: "Mercado Pago não configurado no servidor." },
        { status: 500 },
      );
    }

    if (!supabase) {
      return Response.json(
        { error: "Supabase Admin não configurado no servidor." },
        { status: 500 },
      );
    }

    const { appointmentId } = parsed.data;

    const { data, error } = await supabase
      .from("appointments")
      .select(
        `
          id,
          status,
          payment_status,
          service:services (name),
          barber:barbers (
            profile:profiles (full_name)
          )
        `,
      )
      .eq("id", appointmentId)
      .maybeSingle();

    if (error) {
      console.error("Erro ao consultar agendamento:", error);

      return Response.json(
        { error: "Não foi possível consultar o agendamento." },
        { status: 500 },
      );
    }

    if (!data) {
      return Response.json(
        { error: "Agendamento não encontrado." },
        { status: 404 },
      );
    }

    const appointment = data as unknown as AppointmentRow;

    if (appointment.status === "canceled") {
      return Response.json(
        { error: "Esse agendamento foi cancelado." },
        { status: 409 },
      );
    }

    if (appointment.status === "completed") {
      return Response.json(
        { error: "Esse atendimento já foi concluído." },
        { status: 409 },
      );
    }

    if (appointment.payment_status === "paid") {
      return Response.json(
        { error: "O sinal desse agendamento já foi pago." },
        { status: 409 },
      );
    }

    /*
     * O pagamento pode ser criado imediatamente após o agendamento.
     * Portanto, status "pending" e "confirmed" são aceitos.
     */
    if (!["pending", "confirmed"].includes(appointment.status)) {
      return Response.json(
        { error: "Esse agendamento não está disponível para pagamento." },
        { status: 409 },
      );
    }

    const service = firstOrValue(appointment.service);
    const barber = firstOrValue(appointment.barber);
    const barberProfile = barber
      ? firstOrValue(barber.profile)
      : null;

    const serviceName = service?.name ?? "Agendamento";
    const barberName = barberProfile?.full_name ?? "Barbeiro";
    const applicationUrl = getApplicationUrl(request);

    const client = new MercadoPagoConfig({
      accessToken,
      options: {
        timeout: 10_000,
        idempotencyKey: `deposit-${appointment.id}`,
      },
    });

    const preference = new Preference(client);

    const created = await preference.create({
      body: {
        external_reference: appointment.id,

        items: [
          {
            id: appointment.id,
            title: `Sinal - ${serviceName}`,
            description: `Sinal do agendamento com ${barberName}`,
            quantity: 1,
            unit_price: DEPOSIT_AMOUNT_BRL,
            currency_id: DEPOSIT_CURRENCY,
          },
        ],

        metadata: {
          appointment_id: appointment.id,
          payment_type: "booking_deposit",
          deposit_amount: DEPOSIT_AMOUNT_BRL,
        },

        back_urls: {
          success:
            `${applicationUrl}/agendar?pagamento=sucesso` +
            `&agendamento=${encodeURIComponent(appointment.id)}`,
          pending:
            `${applicationUrl}/agendar?pagamento=pendente` +
            `&agendamento=${encodeURIComponent(appointment.id)}`,
          failure:
            `${applicationUrl}/agendar?pagamento=falhou` +
            `&agendamento=${encodeURIComponent(appointment.id)}`,
        },

        auto_return: "approved",
        notification_url: `${applicationUrl}/api/payments/webhook`,

        payment_methods: {
          installments: 1,
        },

        statement_descriptor: "ELGELIO BARBER",
      },
    });

    const checkoutUrl =
      created.init_point || created.sandbox_init_point;

    if (!checkoutUrl) {
      return Response.json(
        { error: "O Mercado Pago não retornou o checkout." },
        { status: 502 },
      );
    }

    return Response.json(
      {
        checkoutUrl,
        preferenceId: created.id,
        appointmentId: appointment.id,
        amount: DEPOSIT_AMOUNT_BRL,
        currency: DEPOSIT_CURRENCY,
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("Erro ao criar preferência do Mercado Pago:", error);

    return Response.json(
      {
        error: "Não foi possível preparar o pagamento do sinal.",
        details:
          process.env.NODE_ENV === "development" &&
          error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  }
}