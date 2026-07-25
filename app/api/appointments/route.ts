import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const bookingSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(8).max(24),
  customerEmail: z.string().email().optional().or(z.literal("")),
  barberId: z.string().uuid(),
  serviceId: z.string().min(1),
  startsAt: z.string().datetime(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = bookingSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json(
        { error: "Confira os dados do agendamento." },
        { status: 400 },
      );
    }

    const supabase = getSupabaseAdmin();

    if (!supabase) {
      return Response.json(
        { error: "O sistema de agendamento está indisponível." },
        { status: 503 },
      );
    }

    const input = parsed.data;

    const { data: service, error: serviceError } = await supabase
      .from("services")
      .select("id, duration_minutes, price")
      .eq("id", input.serviceId)
      .eq("active", true)
      .single();

    if (serviceError || !service) {
      return Response.json(
        { error: "Serviço não encontrado." },
        { status: 404 },
      );
    }

    const startsAt = new Date(input.startsAt);

    if (Number.isNaN(startsAt.getTime())) {
      return Response.json(
        { error: "Data ou horário inválido." },
        { status: 400 },
      );
    }

    if (startsAt.getTime() <= Date.now()) {
      return Response.json(
        { error: "Escolha um horário futuro." },
        { status: 400 },
      );
    }

    const endsAt = new Date(
      startsAt.getTime() + service.duration_minutes * 60_000,
    );

    const { data: appointment, error } = await supabase
      .from("appointments")
      .insert({
        customer_name: input.customerName,
        customer_phone: input.customerPhone,
        customer_email: input.customerEmail || null,
        barber_id: input.barberId,
        service_id: input.serviceId,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        total_price: service.price,
        status: "pending",
        payment_status: "pending",
      })
      .select("id")
      .single();

    if (error) {
      if (
        error.code === "23P01" ||
        error.message.includes("appointments_no_time_overlap")
      ) {
        return Response.json(
          {
            error:
              "Esse horário acabou de ser reservado. Escolha outro horário.",
          },
          { status: 409 },
        );
      }

      console.error("Erro ao criar agendamento:", error);

      return Response.json(
        { error: "Não foi possível salvar o agendamento." },
        { status: 500 },
      );
    }

    if (!appointment) {
      return Response.json(
        { error: "Não foi possível salvar o agendamento." },
        { status: 500 },
      );
    }

    return Response.json(
      {
        id: appointment.id,
        status: "pending",
        nextStep: "payment",
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Erro inesperado no agendamento:", error);

    return Response.json(
      { error: "Ocorreu um erro inesperado." },
      { status: 500 },
    );
  }
}