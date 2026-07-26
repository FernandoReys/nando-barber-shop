import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  barbers as demoBarbers,
  services as demoServices,
} from "@/lib/demo-data";

export const dynamic = "force-dynamic";

type ProfileRow = {
  full_name: string;
  avatar_url: string | null;
  active: boolean;
};

type BarberRow = {
  id: string;
  specialty: string;
  profiles: ProfileRow | ProfileRow[];
};

type ServiceRow = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price: number | string;
};

function createSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function GET() {
  try {
    const supabase = createSupabaseAdmin();

    if (!supabase) {
      return NextResponse.json(
        {
          barbers: demoBarbers.map(
            ({ id, name, specialty, image }) => ({
              id,
              name,
              specialty,
              image,
            }),
          ),
          services: demoServices,
        },
        {
          headers: {
            "Cache-Control": "no-store",
          },
        },
      );
    }

    const [barbersResult, servicesResult] = await Promise.all([
      supabase
        .from("barbers")
        .select(
          `
            id,
            specialty,
            profiles!inner (
              full_name,
              avatar_url,
              active
            )
          `,
        )
        .eq("active", true)
        .eq("bookable", true)
        .eq("profiles.active", true)
        .order("created_at", { ascending: true }),

      supabase
        .from("services")
        .select(
          "id, name, description, duration_minutes, price",
        )
        .eq("active", true)
        .order("created_at", { ascending: true }),
    ]);

    if (barbersResult.error) {
      throw barbersResult.error;
    }

    if (servicesResult.error) {
      throw servicesResult.error;
    }

    const barbers = (
      (barbersResult.data ?? []) as unknown as BarberRow[]
    ).flatMap((barber) => {
      const profile = Array.isArray(barber.profiles)
        ? barber.profiles[0]
        : barber.profiles;

      if (!profile?.full_name || !profile.active) {
        return [];
      }

      return [
        {
          id: barber.id,
          name: profile.full_name,
          specialty:
            barber.specialty ||
            "Cortes masculinos, barba e acabamento",
          image:
            profile.avatar_url?.trim() ||
            "/imagens/degrade.jpg",
        },
      ];
    });

    const services = (
      (servicesResult.data ?? []) as unknown as ServiceRow[]
    ).map((service) => ({
      id: service.id,
      name: service.name,
      description: service.description ?? "",
      duration: service.duration_minutes,
      price: Number(service.price),
    }));

    return NextResponse.json(
      {
        barbers,
        services,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error(
      "Erro ao carregar opções de agendamento:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Não foi possível carregar barbeiros e serviços.",
      },
      {
        status: 500,
      },
    );
  }
}