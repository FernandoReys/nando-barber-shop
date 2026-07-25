/**
 * Valor fixo do sinal (depósito) cobrado para confirmar um agendamento.
 * Este arquivo não importa nada do Node.js de propósito, para poder ser
 * usado também em componentes do navegador (só para exibir o valor).
 *
 * A validação de segurança de verdade (o que realmente é cobrado e
 * confirmado) mora em `lib/payments.ts`, que só roda no servidor.
 */
export const DEPOSIT_AMOUNT_BRL = 10;
export const DEPOSIT_CURRENCY = "BRL";

const AMOUNT_TOLERANCE = 0.01;

export function isValidDepositAmount(amount: number): boolean {
  return Math.abs(amount - DEPOSIT_AMOUNT_BRL) <= AMOUNT_TOLERANCE;
}
