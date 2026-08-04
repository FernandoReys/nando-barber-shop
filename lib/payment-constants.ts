export const DEPOSIT_AMOUNT_BRL = 10;

export const DEPOSIT_CURRENCY = "BRL" as const;

/**
 * Confirma se o pagamento recebido corresponde
 * exatamente ao valor do sinal.
 */
export function isValidDepositAmount(
  amount: number | string | null | undefined,
): boolean {
  const normalizedAmount = Number(amount);

  return (
    Number.isFinite(normalizedAmount) &&
    Math.abs(
      normalizedAmount - DEPOSIT_AMOUNT_BRL,
    ) < 0.001
  );
}