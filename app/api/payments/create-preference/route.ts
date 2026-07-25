import { MercadoPagoConfig, Preference } from "mercadopago";
import { z } from "zod";

import {
  DEPOSIT_AMOUNT_BRL,
  DEPOSIT_CURRENCY,
} from "@/lib/payments";

import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const paymentSchema = z.object({
  appointmentId: z
    .string()
    .uuid("Código do agendamento inválido."),

  email: z
    .string()
    .email("E-mail inválido.")
    .optional()
    .or(z.literal("")),
});

type ServiceRelation =
  | {
      name: string | null;
    }
  | {
      name: string | null;
    }[]
  | null;

type ProfileRelation =
  | {
      full_name: string | null;
    }
  | {
      full_name: string | null;
    }[]
  | null;

type BarberRelation =
  | {
      profile: ProfileRelation;
    }
  | {
      profile: ProfileRelation;
    }[]
  | null;

type AppointmentRow = {
  id: string;
  status: string;
  payment_status: string;
  customer_email: string | null;
  service: ServiceRelation;
  barber: BarberRelation;
};

type MercadoPagoErrorData = {
  message?: unknown;
  status?: unknown;
  code?: unknown;
  cause?: unknown;
  response?: unknown;
};

function firstOrValue<T>(
  value: T | T[] | null | undefined,
): T | null {
  if (!value) {
    return null;
  }

  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value;
}

function normalizeAppUrl(
  value: string | undefined,
): string | null {
  if (!value) {
    return null;
  }

  const normalized = value
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\/+$/, "");

  try {
    return new URL(normalized).origin;
  } catch {
    return null;
  }
}

function isPublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);

    const localHosts = [
      "localhost",
      "127.0.0.1",
      "0.0.0.0",
    ];

    return (
      url.protocol === "https:" &&
      !localHosts.includes(url.hostname)
    );
  } catch {
    return false;
  }
}

function normalizeAccessToken(
  value: string | undefined,
): string | null {
  if (!value) {
    return null;
  }

  const token = value
    .trim()
    .replace(/^["']|["']$/g, "");

  if (!token) {
    return null;
  }

  return token;
}

function hideToken(token: string): string {
  if (token.length <= 12) {
    return "********";
  }

  return `${token.slice(0, 8)}...${token.slice(-4)}`;
}

function getErrorDetails(error: unknown) {
  let message =
    "Erro desconhecido ao criar a preferência.";

  let status: number | null = null;
  let code: string | null = null;
  let cause: unknown = null;
  let response: unknown = null;

  if (error instanceof Error) {
    message = error.message;
  }

  if (typeof error === "object" && error !== null) {
    const mercadoPagoError =
      error as MercadoPagoErrorData;

    if (
      typeof mercadoPagoError.message === "string"
    ) {
      message = mercadoPagoError.message;
    }

    if (
      typeof mercadoPagoError.status === "number"
    ) {
      status = mercadoPagoError.status;
    }

    if (typeof mercadoPagoError.code === "string") {
      code = mercadoPagoError.code;
    }

    cause = mercadoPagoError.cause ?? null;
    response = mercadoPagoError.response ?? null;
  }

  return {
    message,
    status,
    code,
    cause,
    response,
  };
}

export async function POST(request: Request) {
  try {
    let requestBody: unknown;

    try {
      requestBody = await request.json();
    } catch {
      return Response.json(
        {
          error:
            "O corpo da requisição não contém um JSON válido.",
        },
        {
          status: 400,
        },
      );
    }

    const parsed =
      paymentSchema.safeParse(requestBody);

    if (!parsed.success) {
      return Response.json(
        {
          error: "Dados de pagamento inválidos.",
          details: parsed.error.flatten(),
        },
        {
          status: 400,
        },
      );
    }

    const accessToken = normalizeAccessToken(
      process.env.MERCADO_PAGO_ACCESS_TOKEN,
    );

    if (!accessToken) {
      return Response.json(
        {
          error: "Mercado Pago não configurado.",
          details:
            "MERCADO_PAGO_ACCESS_TOKEN está vazia no arquivo .env.local.",
        },
        {
          status: 503,
        },
      );
    }

    const tokenLooksValid =
      accessToken.startsWith("APP_USR-") ||
      accessToken.startsWith("TEST-");

    if (!tokenLooksValid) {
      return Response.json(
        {
          error:
            "O Access Token do Mercado Pago parece inválido.",
          details:
            "Copie o Access Token completo nas credenciais da aplicação do Mercado Pago.",
          tokenPreview: hideToken(accessToken),
        },
        {
          status: 503,
        },
      );
    }

    const supabase = getSupabaseAdmin();

    if (!supabase) {
      return Response.json(
        {
          error: "Supabase não configurado.",
          details:
            "Não foi possível iniciar o cliente administrativo do Supabase.",
        },
        {
          status: 503,
        },
      );
    }

    const { appointmentId, email } = parsed.data;

    const {
      data,
      error: appointmentError,
    } = await supabase
      .from("appointments")
      .select(
        `
          id,
          status,
          payment_status,
          customer_email,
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
        "Erro ao consultar agendamento:",
        appointmentError,
      );

      return Response.json(
        {
          error:
            "Não foi possível consultar o agendamento.",
          details: appointmentError.message,
        },
        {
          status: 500,
        },
      );
    }

    if (!data) {
      return Response.json(
        {
          error: "Agendamento não encontrado.",
        },
        {
          status: 404,
        },
      );
    }

    const appointment =
      data as unknown as AppointmentRow;

    if (appointment.status === "canceled") {
      return Response.json(
        {
          error:
            "Esse agendamento foi cancelado.",
        },
        {
          status: 409,
        },
      );
    }

    if (appointment.payment_status === "paid") {
      return Response.json(
        {
          error:
            "O sinal desse agendamento já foi pago.",
        },
        {
          status: 409,
        },
      );
    }

    const service = firstOrValue(
      appointment.service,
    );

    const barber = firstOrValue(
      appointment.barber,
    );

    const barberProfile = barber
      ? firstOrValue(barber.profile)
      : null;

    const serviceName =
      service?.name?.trim() || "Agendamento";

    const barberName =
      barberProfile?.full_name?.trim();

    const title = (
      barberName
        ? `Sinal ${serviceName} - ${barberName}`
        : `Sinal ${serviceName}`
    ).slice(0, 120);

    const payerEmail =
      email?.trim() ||
      appointment.customer_email?.trim() ||
      undefined;

    const configuredAppUrl = normalizeAppUrl(
      process.env.NEXT_PUBLIC_APP_URL,
    );

    const requestOrigin = new URL(
      request.url,
    ).origin;

    const appUrl =
      configuredAppUrl ?? requestOrigin;

    const hasPublicUrl =
      isPublicHttpsUrl(appUrl);

    const mercadoPagoClient =
      new MercadoPagoConfig({
        accessToken,
        options: {
          timeout: 15_000,
        },
      });

    const preferenceClient = new Preference(
      mercadoPagoClient,
    );

    /*
     * Em localhost, as URLs de retorno e webhook
     * não são enviadas. Elas só são adicionadas
     * quando NEXT_PUBLIC_APP_URL for HTTPS e pública.
     */
    const preferenceBody = {
      external_reference: appointment.id,

      items: [
        {
          id: appointment.id,
          title,
          quantity: 1,
          unit_price: Number(
            DEPOSIT_AMOUNT_BRL,
          ),
          currency_id: DEPOSIT_CURRENCY,
        },
      ],

      ...(payerEmail
        ? {
            payer: {
              email: payerEmail,
            },
          }
        : {}),

      ...(hasPublicUrl
        ? {
            back_urls: {
              success:
                `${appUrl}/agendar` +
                "?pagamento=sucesso",

              pending:
                `${appUrl}/agendar` +
                "?pagamento=pendente",

              failure:
                `${appUrl}/agendar` +
                "?pagamento=falhou",
            },

            auto_return:
              "approved" as const,

            notification_url:
              `${appUrl}/api/payments/webhook`,
          }
        : {}),
    };

    console.log(
      "Criando preferência no Mercado Pago:",
      {
        appointmentId: appointment.id,
        title,
        amount: Number(
          DEPOSIT_AMOUNT_BRL,
        ),
        currency: DEPOSIT_CURRENCY,
        payerEmailConfigured:
          Boolean(payerEmail),
        publicUrlConfigured:
          hasPublicUrl,
        tokenType: accessToken.startsWith(
          "TEST-",
        )
          ? "test"
          : "production",
        tokenPreview:
          hideToken(accessToken),
      },
    );

    const createdPreference =
      await preferenceClient.create({
        body: preferenceBody,
      });

    const isTestToken =
      accessToken.startsWith("TEST-");

    const checkoutUrl = isTestToken
      ? createdPreference.sandbox_init_point ??
        createdPreference.init_point
      : createdPreference.init_point ??
        createdPreference.sandbox_init_point;

    if (
      !createdPreference.id ||
      !checkoutUrl
    ) {
      console.error(
        "Resposta incompleta do Mercado Pago:",
        createdPreference,
      );

      return Response.json(
        {
          error:
            "O Mercado Pago não retornou uma página de pagamento.",
          details:
            "A preferência foi criada sem id ou sem URL de checkout.",
        },
        {
          status: 502,
        },
      );
    }

    return Response.json(
      {
        checkoutUrl,
        preferenceId:
          createdPreference.id,
        environment: isTestToken
          ? "test"
          : "production",
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error: unknown) {
    const details =
      getErrorDetails(error);

    console.error(
      "Erro completo do Mercado Pago:",
      {
        message: details.message,
        status: details.status,
        code: details.code,
        cause: details.cause,
        response: details.response,
      },
    );

    const mercadoPagoStatus =
      details.status;

    const responseStatus =
      mercadoPagoStatus === 400
        ? 400
        : mercadoPagoStatus === 401
          ? 401
          : mercadoPagoStatus === 403
            ? 403
            : 500;

    const isPolicyBlock =
      responseStatus === 403 ||
      details.message.includes(
        "PA_UNAUTHORIZED_RESULT_FROM_POLICIES",
      );

    return Response.json(
      {
        error: isPolicyBlock
          ? "O Mercado Pago bloqueou esta credencial ou operação."
          : "Não foi possível iniciar o pagamento.",

        details: details.message,

        mercadoPagoStatus:
          details.status,

        mercadoPagoCode:
          details.code,

        mercadoPagoCause:
          details.cause,

        suggestion: isPolicyBlock
          ? "Verifique se o Access Token pertence à aplicação correta, se é uma credencial ativa e se a conta do Mercado Pago está autorizada a receber pagamentos."
          : null,
      },
      {
        status: responseStatus,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}