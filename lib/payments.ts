import crypto from "node:crypto";

export { DEPOSIT_AMOUNT_BRL, DEPOSIT_CURRENCY, isValidDepositAmount } from "@/lib/payment-constants";

type SignatureParts = {
  ts: string | null;
  hash: string | null;
};

function parseSignatureHeader(xSignature: string): SignatureParts {
  const parts = xSignature.split(",");
  let ts: string | null = null;
  let hash: string | null = null;

  for (const part of parts) {
    const [rawKey, rawValue] = part.split("=");
    if (!rawKey || !rawValue) continue;
    const key = rawKey.trim();
    const value = rawValue.trim();
    if (key === "ts") ts = value;
    else if (key === "v1") hash = value;
  }

  return { ts, hash };
}

/**
 * Valida a assinatura enviada pelo Mercado Pago no header `x-signature`
 * do webhook, conforme a documentação oficial:
 * https://www.mercadopago.com.br/developers/en/docs/your-integrations/notifications/webhooks
 *
 * Sem essa validação, qualquer pessoa poderia forjar uma chamada para
 * `/api/payments/webhook` dizendo "esse pagamento foi aprovado" sem
 * nunca ter pago nada.
 */
export function verifyMercadoPagoSignature(options: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string;
}): boolean {
  const { xSignature, xRequestId, dataId, secret } = options;
  if (!xSignature || !xRequestId || !dataId || !secret) return false;

  const { ts, hash } = parseSignatureHeader(xSignature);
  if (!ts || !hash) return false;

  const manifest = `id:${dataId.toLowerCase()};request-id:${xRequestId};ts:${ts};`;
  const expectedHash = crypto
    .createHmac("sha256", secret)
    .update(manifest)
    .digest("hex");

  const expected = Buffer.from(expectedHash, "utf8");
  const received = Buffer.from(hash, "utf8");
  if (expected.length !== received.length) return false;

  return crypto.timingSafeEqual(expected, received);
}
