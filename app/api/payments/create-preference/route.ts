import { MercadoPagoConfig, Preference } from "mercadopago";
import { z } from "zod";

import { DEPOSIT_AMOUNT_BRL, DEPOSIT_CURRENCY } from "@/lib/payments";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const paymentSchema = z.object({
  appointmentId: z
    .string()
    .trim()
    .min(1, "O código do agendamento é obrigatório."),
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
  barber: BarberRelation | BarberRelation[] | null;
  service: ServiceRelation | ServiceRelation[] | null;
};

function firstOrValue<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value;
}

function getApplicationUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(
    /\/+$/,
    "",
  );

  if (!configuredUrl) {
    throw new Error(
      "A variável NEXT_PUBLIC_APP_URL não foi configurada.",
    );
  }

  const parsedUrl = new URL(configuredUrl);

  if (
    process.env.NODE_ENV === "production" &&
    parsedUrl.protocol !== "https:"
  ) {
    throw new Error(
      "A NEXT_PUBLIC_APP_URL precisa utilizar HTTPS em produção.",
    );
  }

  return parsedUrl.origin;
}

export async function POST(request: Request) {
  try {
    /*
     * O cliente informa somente qual agendamento deseja pagar.
     * O valor do sinal nunca é recebido pelo navegador.
     */
    const requestBody = await request.json();
    const parsedBody = paymentSchema.safeParse(requestBody);

    if (!parsedBody.success) {
      return Response.json(
        {
          error: "Dados de pagamento inválidos.",
          details:
            parsedBody.error.issues[0]?.message ??
            "Agendamento não informado.",
        },
        { status: 400 },
      );
    }

    const accessToken =
      process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();

    if (!accessToken) {
      console.error(
        "A variável MERCADOPAGO_ACCESS_TOKEN não foi configurada.",
      );

      return Response.json(
        {
          error:
            "O Mercado Pago não está configurado no servidor.",
        },
        { status: 500 },
      );
    }

    const supabase = getSupabaseAdmin();

    if (!supabase) {
      console.error(
        "O cliente administrativo do Supabase não foi configurado.",
      );

      return Response.json(
        {
          error:
            "O banco de dados não está configurado no servidor.",
        },
        { status: 500 },
      );
    }

    const { appointmentId } = parsedBody.data;

    /*
     * Consulta o agendamento diretamente no servidor.
     * O preço nunca é aceito a partir do frontend.
     */
    const { data, error: appointmentError } = await supabase
      .from("appointments")
      .select(
        `
          id,
          status,
          payment_status,
          service:services (
            name
          ),
          barber:barbers (
            profile:profiles (
              full_name
            )
          )
        `,
      )
      .eq("id", appointmentId)
      .maybeSingle();

    if (appointmentError) {
      console.error(
        "Erro ao consultar o agendamento:",
        appointmentError,
      );

      return Response.json(
        {
          error:
            "Não foi possível consultar o agendamento.",
        },
        { status: 500 },
      );
    }

    if (!data) {
      return Response.json(
        {
          error: "Agendamento não encontrado.",
        },
        { status: 404 },
      );
    }

    const appointment =
      data as unknown as AppointmentRow;

    /*
     * No seu fluxo, o barbeiro precisa confirmar primeiro.
     * Somente depois o cliente pode pagar o sinal.
     */
    if (appointment.status === "pending") {
      return Response.json(
        {
          error:
            "O barbeiro ainda não confirmou esse agendamento.",
        },
        { status: 409 },
      );
    }

    if (appointment.status === "canceled") {
      return Response.json(
        {
          error: "Esse agendamento foi cancelado.",
        },
        { status: 409 },
      );
    }

    if (appointment.status === "completed") {
      return Response.json(
        {
          error: "Esse atendimento já foi concluído.",
        },
        { status: 409 },
      );
    }

    if (appointment.status !== "confirmed") {
      return Response.json(
        {
          error:
            "Esse agendamento não está disponível para pagamento.",
        },
        { status: 409 },
      );
    }

    if (appointment.payment_status === "paid") {
      return Response.json(
        {
          error:
            "O sinal desse agendamento já foi pago.",
        },
        { status: 409 },
      );
    }

    const service = firstOrValue(appointment.service);
    const barber = firstOrValue(appointment.barber);
    const barberProfile = barber
      ? firstOrValue(barber.profile)
      : null;

    const serviceName =
      service?.name ?? "Serviço da barbearia";

    const barberName =
      barberProfile?.full_name ?? "Barbeiro";

    const title = `Sinal - ${serviceName}`;

    const applicationUrl = getApplicationUrl();

    /*
     * Uma chave de idempotência evita criar várias cobranças
     * quando o cliente clica repetidamente no botão.
     */
    const mercadoPagoClient = new MercadoPagoConfig({
      accessToken,
      options: {
        timeout: 10_000,
        idempotencyKey: `deposit-${appointment.id}`,
      },
    });

    const preference = new Preference(
      mercadoPagoClient,
    );

    const createdPreference = await preference.create({
      body: {
        external_reference: appointment.id,

        items: [
          {
            id: appointment.id,
            title,
            description:
              `Sinal do agendamento de ${serviceName} com ${barberName}`,
            quantity: 1,

            /*
             * O valor é fixado no servidor.
             * O navegador não consegue mudar esse valor.
             */
            unit_price: DEPOSIT_AMOUNT_BRL,
            currency_id: DEPOSIT_CURRENCY,
          },
        ],

        metadata: {
          appointment_id: appointment.id,
          payment_type: "booking_deposit",
          deposit_amount: DEPOSIT_AMOUNT_BRL,
          service_name: serviceName,
          barber_name: barberName,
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

        /*
         * O webhook receberá as mudanças do pagamento.
         */
        notification_url:
          `${applicationUrl}/api/payments/webhook`,

        /*
         * Como o valor é somente R$ 10, não permitimos parcelamento.
         */
        payment_methods: {
          installments: 1,
        },

        statement_descriptor: "ELGELIO BARBER",
      },
    });

    const isTestCredential =
      accessToken.startsWith("TEST-");

    /*
     * Credencial produtiva: init_point.
     * Credencial de teste: sandbox_init_point.
     */
    const checkoutUrl = isTestCredential
      ? createdPreference.sandbox_init_point
      : createdPreference.init_point;

    if (!checkoutUrl) {
      console.error(
        "O Mercado Pago não retornou uma URL de checkout.",
        {
          preferenceId: createdPreference.id,
          isTestCredential,
        },
      );

      return Response.json(
        {
          error:
            "O Mercado Pago não retornou o link de pagamento.",
        },
        { status: 502 },
      );
    }

    return Response.json(
      {
        checkoutUrl,
        preferenceId: createdPreference.id,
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
    console.error(
      "Erro ao criar preferência no Mercado Pago:",
      error,
    );

    const details =
      error instanceof Error
        ? error.message
        : "Erro desconhecido.";

    return Response.json(
      {
        error:
          "Não foi possível preparar o pagamento do sinal.",
        details:
          process.env.NODE_ENV === "development"
            ? details
            : undefined,
      },
      { status: 500 },
    );
  }
}