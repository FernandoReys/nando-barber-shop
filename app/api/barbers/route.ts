import { z } from "zod";
import { getSupabaseAdmin, getSupabaseAuthClient } from "@/lib/supabase/server";

const barberSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().email(),
  phone: z.string().trim().min(8).max(24),
  specialty: z.string().trim().min(2).max(120),
  temporaryPassword: z.string().min(8).max(72),
});

export async function POST(request: Request) {
  const parsed = barberSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Preencha todos os campos corretamente." }, { status: 400 });

  const admin = getSupabaseAdmin();
  const authClient = getSupabaseAuthClient();
  if (!admin || !authClient) {
    return Response.json({ id: `demo-${Date.now()}`, demo: true }, { status: 201 });
  }

  const token = request.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return Response.json({ error: "Faça login novamente." }, { status: 401 });

  const { data: userData } = await authClient.auth.getUser(token);
  if (!userData.user) return Response.json({ error: "Sessão inválida." }, { status: 401 });

  const { data: currentProfile } = await admin.from("profiles").select("role").eq("id", userData.user.id).single();
  if (currentProfile?.role !== "owner") {
    return Response.json({ error: "Somente o gestor pode adicionar barbeiros." }, { status: 403 });
  }

  const input = parsed.data;
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.temporaryPassword,
    email_confirm: true,
    user_metadata: { full_name: input.name, role: "barber" },
  });
  if (authError || !created.user) {
    return Response.json({ error: authError?.message || "Não foi possível criar o acesso." }, { status: 400 });
  }

  const { error: profileError } = await admin.from("profiles").upsert({
    id: created.user.id,
    full_name: input.name,
    phone: input.phone,
    role: "barber",
  });
  if (profileError) return Response.json({ error: "A conta foi criada, mas o perfil precisa ser revisado." }, { status: 500 });

  const { data: barber, error: barberError } = await admin
    .from("barbers")
    .insert({ profile_id: created.user.id, specialty: input.specialty, active: true, bookable: true })
    .select("id")
    .single();
  if (barberError || !barber) return Response.json({ error: "Não foi possível criar a agenda do profissional." }, { status: 500 });

  return Response.json({ id: barber.id }, { status: 201 });
}

export async function DELETE(request: Request) {
  const admin = getSupabaseAdmin();
  const authClient = getSupabaseAuthClient();
  const barberId = new URL(request.url).searchParams.get("id");

  if (!admin || !authClient) {
    return Response.json({ removed: true, demo: true });
  }
  if (!barberId) return Response.json({ error: "Barbeiro não informado." }, { status: 400 });

  const token = request.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return Response.json({ error: "Faça login novamente." }, { status: 401 });
  const { data: userData } = await authClient.auth.getUser(token);
  if (!userData.user) return Response.json({ error: "Sessão inválida." }, { status: 401 });
  const { data: currentProfile } = await admin.from("profiles").select("role").eq("id", userData.user.id).single();
  if (currentProfile?.role !== "owner") {
    return Response.json({ error: "Somente o proprietário pode remover barbeiros." }, { status: 403 });
  }

  const { data: barber } = await admin.from("barbers").select("profile_id").eq("id", barberId).single();
  if (!barber) return Response.json({ error: "Barbeiro não encontrado." }, { status: 404 });

  const { error } = await admin
    .from("barbers")
    .update({ active: false, bookable: false })
    .eq("id", barberId);
  if (error) return Response.json({ error: "Não foi possível remover o barbeiro." }, { status: 500 });

  await admin.from("profiles").update({ active: false }).eq("id", barber.profile_id);
  return Response.json({ removed: true });
}
