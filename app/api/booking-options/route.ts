import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import {
  barbers as demoBarbers,
  services as demoServices,
} from "@/lib/demo-data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ProfileRow = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  active: boolean | null;
};

type ServiceRow = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price: number | string;
};

function normalizeSupabaseUrl(rawValue: string | undefined) {
  if (!rawValue) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL não foi encontrada no .env.local.",
    );
  }

  let url = rawValue.trim();

  // Remove aspas
  url = url.replace(/^["']|["']$/g, "");

  // Corrige valor duplicado:
  // NEXT_PUBLIC_SUPABASE_URL=NEXT_PUBLIC_SUPABASE_URL=https://...
  const duplicatedPrefix = "NEXT_PUBLIC_SUPABASE_URL=";

  if (url.includes(duplicatedPrefix)) {
    url = url.substring(
      url.lastIndexOf(duplicatedPrefix) +
        duplicatedPrefix.length,
    );
  }

  // Remove a rota da API REST, pois o Supabase JS adiciona isso sozinho
  url = url.replace(/\/rest\/v1\/?$/i, "");

  // Remove barras extras no final
  url = url.replace(/\/+$/, "");

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error(
      `A URL do Supabase continua inválida: "${url}".`,
    );
  }

  if (
    parsedUrl.protocol !== "http:" &&
    parsedUrl.protocol !== "https:"
  ) {
    throw new Error(
      "A URL do Supabase precisa começar com http:// ou https://.",
    );
  }

  return parsedUrl.origin;
}

function createSupabaseAdmin() {
  const supabaseUrl = normalizeSupabaseUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );

  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!serviceRoleKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY está vazia no .env.local.",
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function getDemoOptions() {
  return {
    barbers: demoBarbers.map(
      ({ id, name, specialty, image }) => ({
        id,
        name,
        specialty,
        image,
      }),
    ),
    services: demoServices,
  };
}

export async function GET() {
  try {
    const supabase = createSupabaseAdmin();

    const barbersResult = await supabase
      .from("barbers")
      .select(`
        id,
        specialty,
        profile_id,
        active,
        bookable
      `)
      .eq("active", true)
      .eq("bookable", true)
      .order("created_at", {
        ascending: true,
      });

    if (barbersResult.error) {
      throw new Error(
        `Erro ao buscar barbeiros: ${barbersResult.error.message}`,
      );
    }

    const profileIds = (barbersResult.data ?? [])
      .map((barber) => barber.profile_id)
      .filter(
        (profileId): profileId is string =>
          typeof profileId === "string" &&
          profileId.length > 0,
      );

    let profiles: ProfileRow[] = [];

    if (profileIds.length > 0) {
      const profilesResult = await supabase
        .from("profiles")
        .select(`
          id,
          full_name,
          avatar_url,
          active
        `)
        .in("id", profileIds)
        .eq("active", true);

      if (profilesResult.error) {
        throw new Error(
          `Erro ao buscar perfis: ${profilesResult.error.message}`,
        );
      }

      profiles =
        (profilesResult.data ?? []) as ProfileRow[];
    }

    const servicesResult = await supabase
      .from("services")
      .select(`
        id,
        name,
        description,
        duration_minutes,
        price
      `)
      .eq("active", true)
      .order("created_at", {
        ascending: true,
      });

    if (servicesResult.error) {
      throw new Error(
        `Erro ao buscar serviços: ${servicesResult.error.message}`,
      );
    }

    const profilesMap = new Map(
      profiles.map((profile) => [
        profile.id,
        profile,
      ]),
    );

    const barbers = (barbersResult.data ?? []).flatMap(
      (barber) => {
        const profile = profilesMap.get(
          barber.profile_id,
        );

        const fullName =
          profile?.full_name?.trim();

        if (!profile || !fullName) {
          return [];
        }

        return [
          {
            id: barber.id,
            name: fullName,
            specialty:
              barber.specialty?.trim() ?? "",
            image: profile.avatar_url,
          },
        ];
      },
    );

    const services = (
      (servicesResult.data ?? []) as ServiceRow[]
    ).map((service) => ({
      id: service.id,
      name: service.name,
      description:
        service.description ?? "",
      duration: Number(
        service.duration_minutes,
      ),
      price: Number(service.price),
    }));

    return NextResponse.json(
      {
        barbers,
        services,
      },
      {
        status: 200,
        headers: {
          "Cache-Control":
            "no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch (error) {
    const details =
      error instanceof Error
        ? error.message
        : "Erro desconhecido.";

    console.error(
      "Erro ao carregar opções de agendamento:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Não foi possível carregar os barbeiros e serviços.",
        details,
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}