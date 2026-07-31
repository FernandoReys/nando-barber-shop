import { MercadoPagoConfig, Preference } from "mercadopago";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { DEPOSIT_AMOUNT_BRL, DEPOSIT_CURRENCY } from "@/lib/payments";

export const runtime = "nodejs";

const paymentSchema = z.object({
  appointmentId: z.string().min(1, "Agendamento inválido."),
});

type AppointmentRow = {
  id: string;
  status: string;
  payment_status: string;
  customer_email: string | null;
  barber:
    | {
        profile:
          | { full_name: string }
          | { full_name: string }[]
          | null;
      }
    | {
        profile:
          | { full_name: string }
          | { full_name: string }[]
          | null;
      }[]
    | null;
  service: { name: string } | { name: string }[] | null;
};

function firstOrValue<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = paymentSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json(
        { error: "Dados de pagamento inválidos." },
        { status: 400 },
      );
    }

    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    const supabase = getSupabaseAdmin();

    if (!accessToken) {
      console.error("MERCADOPAGO_ACCESS_TOKEN não foi configurado.");

      return Response.json(
        { error: "Mercado Pago ainda não foi configurado no servidor." },
        { status: 500 },
      );
    }

    if (!supabase) {
      console.error("Supabase Admin não foi configurado.");

      return Response.json(
        { error: "Banco de dados não configurado no servidor." },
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
          customer_email,
          service:services ( name ),
          barber:barbers (
            profile:profiles ( full_name )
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

    if (appointment.payment_status === "paid") {
      return Response.json(
        { error: "O sinal desse agendamento já foi pago." },
        { status: 409 },
      );
    }

    const service = firstOrValue(appointment.service);
    const barber = firstOrValue(appointment.barber);
    const barberProfile = barber
      ? firstOrValue(barber.profile)
      : null;

    const title = `Sinal — ${service?.name ?? "Agendamento"}${
      barberProfile?.full_name
        ? ` com ${barberProfile.full_name}`
        : ""
    }`;

    const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(
      /\/$/,
      "",
    );

    const requestOrigin = new URL(request.url).origin;

    const isProductionUrl =
      configuredAppUrl &&
      configuredAppUrl.startsWith("https://");

    const origin = isProductionUrl
      ? configuredAppUrl
      : requestOrigin;

    const mercadoPagoClient = new MercadoPagoConfig({
      accessToken,
      options: {
        timeout: 10000,
      },
    });

    const preference = new Preference(mercadoPagoClient);

    const preferenceBody: Parameters<
      typeof preference.create
    >[0]["body"] = {
      external_reference: appointment.id,

      items: [
        {
          id: appointment.id,
          title,
          description: "Sinal para confirmação do agendamento",
          quantity: 1,
          unit_price: DEPOSIT_AMOUNT_BRL,
          currency_id: DEPOSIT_CURRENCY,
        },
      ],

      metadata: {
        appointment_id: appointment.id,
      },

      back_urls: {
        success: `${origin}/agendar?pagamento=sucesso`,
        pending: `${origin}/agendar?pagamento=pendente`,
        failure: `${origin}/agendar?pagamento=falhou`,
      },

      auto_return: "approved",

      statement_descriptor: "ELGELIO BARBER",
    };

    /*
     * O Mercado Pago exige HTTPS para webhooks.
     * Em localhost, não enviamos notification_url.
     */
    if (isProductionUrl) {
      preferenceBody.notification_url =
        `${origin}/api/payments/webhook`;
    }

    const created = await preference.create({
      body: preferenceBody,
    });

    const checkoutUrl =
      created.init_point || created.sandbox_init_point;

    if (!checkoutUrl) {
      console.error(
        "Mercado Pago não retornou uma URL de checkout:",
        created,
      );

      return Response.json(
        { error: "O Mercado Pago não retornou o checkout." },
        { status: 502 },
      );
    }

    return Response.json({
      checkoutUrl,
      preferenceId: created.id,
    });
  } catch (error) {
    console.error("Erro ao criar preferência do Mercado Pago:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Erro desconhecido ao criar pagamento.";

    return Response.json(
      {
        error: "Não foi possível preparar o pagamento.",
        details:
          process.env.NODE_ENV === "development"
            ? message
            : undefined,
      },
      { status: 500 },
    );
  }
}