import { MercadoPagoConfig, Payment } from "mercadopago";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isValidDepositAmount, verifyMercadoPagoSignature } from "@/lib/payments";

export async function POST(request: Request) {
  const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  const webhookSecret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  const supabase = getSupabaseAdmin();
  if (!accessToken || !supabase) return Response.json({ received: true });

  const url = new URL(request.url);
  const rawBody = await request.text();

  let body: { data?: { id?: string | number } } | null = null;
  try {
    body = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    body = null;
  }

  const paymentId = String(body?.data?.id || url.searchParams.get("data.id") || "");
  if (!paymentId) return Response.json({ received: true });

  // Só confiamos na notificação se a assinatura do Mercado Pago for válida.
  // Sem isso, qualquer pessoa poderia chamar essa URL de fora e marcar um
  // agendamento como "pago" sem ter pago nada.
  if (webhookSecret) {
    const isSignatureValid = verifyMercadoPagoSignature({
      xSignature: request.headers.get("x-signature"),
      xRequestId: request.headers.get("x-request-id"),
      dataId: paymentId,
      secret: webhookSecret,
    });

    if (!isSignatureValid) {
      console.error("Webhook do Mercado Pago rejeitado: assinatura inválida.");
      return Response.json({ error: "Assinatura inválida." }, { status: 401 });
    }
  } else {
    // Sem MERCADO_PAGO_WEBHOOK_SECRET configurado não há como validar a
    // origem da notificação. Isso é aceitável só em ambiente de teste.
    console.warn(
      "MERCADO_PAGO_WEBHOOK_SECRET não configurado — o webhook não está validando a origem da notificação.",
    );
  }

  const client = new MercadoPagoConfig({ accessToken });
  const payment = await new Payment(client).get({ id: paymentId });

  if (!payment.external_reference) return Response.json({ received: true });

  const isApproved = payment.status === "approved";
  const amountIsValid = isValidDepositAmount(Number(payment.transaction_amount ?? 0));
  const currencyIsValid = (payment.currency_id ?? "BRL") === "BRL";

  if (isApproved && (!amountIsValid || !currencyIsValid)) {
    // O pagamento foi aprovado, mas com um valor diferente do sinal
    // esperado — não confirmamos o agendamento automaticamente.
    // Isso precisa ser conferido manualmente antes de liberar o horário.
    console.error(
      `Pagamento ${paymentId} aprovado com valor divergente do sinal esperado ` +
        `(recebido: ${payment.transaction_amount} ${payment.currency_id}).`,
    );
    return Response.json({ received: true });
  }

  await supabase
    .from("appointments")
    .update({
      payment_status: isApproved ? "paid" : "pending",
      status: isApproved ? "confirmed" : undefined,
      mercado_pago_payment_id: String(payment.id),
    })
    .eq("id", payment.external_reference);

  return Response.json({ received: true });
}
