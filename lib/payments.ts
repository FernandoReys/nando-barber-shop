import crypto from "node:crypto";

export {
  DEPOSIT_AMOUNT_BRL,
  DEPOSIT_CURRENCY,
  isValidDepositAmount,
} from "@/lib/payment-constants";

type SignatureParts = {
  timestamp: string | null;
  signature: string | null;
};

/**
 * Extrai os valores do header:
 *
 * x-signature: ts=123456789,v1=abcdef...
 */
function parseSignatureHeader(
  xSignature: string,
): SignatureParts {
  const result: SignatureParts = {
    timestamp: null,
    signature: null,
  };

  for (const part of xSignature.split(",")) {
    const separatorIndex = part.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const key = part
      .slice(0, separatorIndex)
      .trim()
      .toLowerCase();

    const value = part
      .slice(separatorIndex + 1)
      .trim();

    if (!value) {
      continue;
    }

    if (key === "ts") {
      result.timestamp = value;
    }

    if (key === "v1") {
      result.signature = value;
    }
  }

  return result;
}

/**
 * Valida a assinatura enviada pelo Mercado Pago.
 *
 * É necessário informar:
 *
 * - x-signature
 * - x-request-id
 * - data.id da notificação
 * - assinatura secreta do webhook
 *
 * A assinatura secreta NÃO é o Access Token.
 */
export function verifyMercadoPagoSignature(options: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string | null | undefined;
}): boolean {
  const {
    xSignature,
    xRequestId,
    dataId,
    secret,
  } = options;

  if (
    !xSignature ||
    !xRequestId ||
    !dataId ||
    !secret
  ) {
    return false;
  }

  const {
    timestamp,
    signature,
  } = parseSignatureHeader(xSignature);

  if (!timestamp || !signature) {
    return false;
  }

  /*
   * O Mercado Pago orienta montar o manifesto nesta ordem:
   *
   * id:[data.id];
   * request-id:[x-request-id];
   * ts:[ts];
   */
  const manifest =
    `id:${dataId.toLowerCase()};` +
    `request-id:${xRequestId};` +
    `ts:${timestamp};`;

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(manifest)
    .digest();

  /*
   * A assinatura v1 é recebida em hexadecimal.
   */
  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }

  const receivedSignature = Buffer.from(
    signature,
    "hex",
  );

  if (
    expectedSignature.length !==
    receivedSignature.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    expectedSignature,
    receivedSignature,
  );
}