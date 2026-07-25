export async function sendAppointmentWhatsApp(input: {
  phone: string;
  customerName: string;
  date: string;
  time: string;
}) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) return { skipped: true };

  const version = process.env.WHATSAPP_API_VERSION || "v23.0";
  const phone = input.phone.replace(/\D/g, "");
  const recipient = phone.startsWith("55") ? phone : `55${phone}`;

  const response = await fetch(
    `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: recipient,
        type: "template",
        template: {
          name: process.env.WHATSAPP_BOOKING_TEMPLATE || "agendamento_confirmado",
          language: { code: "pt_BR" },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: input.customerName },
                { type: "text", text: input.date },
                { type: "text", text: input.time },
              ],
            },
          ],
        },
      }),
    },
  );

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`WhatsApp recusou a notificação: ${detail}`);
  }
  return { skipped: false };
}
