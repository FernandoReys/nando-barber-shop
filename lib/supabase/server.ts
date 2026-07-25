import {
  createClient,
  type SupabaseClient,
} from "@supabase/supabase-js";

let adminClient: SupabaseClient | null = null;

function normalizeSupabaseUrl(
  value: string | undefined,
): string | null {
  if (!value) {
    return null;
  }

  let url = value
    .trim()
    .replace(/^["']|["']$/g, "");

  const duplicatedPrefix =
    "NEXT_PUBLIC_SUPABASE_URL=";

  if (url.includes(duplicatedPrefix)) {
    url = url.slice(
      url.lastIndexOf(duplicatedPrefix) +
        duplicatedPrefix.length,
    );
  }

  url = url
    .replace(/\/rest\/v1\/?$/i, "")
    .replace(/\/+$/, "");

  try {
    const parsedUrl = new URL(url);

    if (
      parsedUrl.protocol !== "http:" &&
      parsedUrl.protocol !== "https:"
    ) {
      return null;
    }

    return parsedUrl.origin;
  } catch {
    return null;
  }
}

function normalizeSupabaseKey(
  value: string | undefined,
): string | null {
  if (!value) {
    return null;
  }

  let key = value
    .trim()
    .replace(/^["']|["']$/g, "");

  const possiblePrefixes = [
    "SUPABASE_SERVICE_ROLE_KEY=",
    "SUPABASE_SECRET_KEY=",
  ];

  for (const prefix of possiblePrefixes) {
    if (key.includes(prefix)) {
      key = key.slice(
        key.lastIndexOf(prefix) +
          prefix.length,
      );
    }
  }

  return key.trim() || null;
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const supabaseUrl = normalizeSupabaseUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );

  const serviceKey = normalizeSupabaseKey(
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  if (!supabaseUrl || !serviceKey) {
    console.error(
      "Supabase administrativo não configurado corretamente.",
      {
        hasValidUrl: Boolean(supabaseUrl),
        hasServiceKey: Boolean(serviceKey),
      },
    );

    return null;
  }

  if (!adminClient) {
    adminClient = createClient(
      supabaseUrl,
      serviceKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      },
    );
  }

  return adminClient;
}