export const OWNER_WHATSAPP = "5511946500974";
export const OWNER_WHATSAPP_DISPLAY = "(11) 94650-0974";

export function whatsappUrl(message?: string) {
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${OWNER_WHATSAPP}${text}`;
}
