import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

function normalizeSupabaseUrl(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  let url = value
    .trim()
    .replace(/^["']|["']$/g, "");

  const duplicatedPrefix = "NEXT_PUBLIC_SUPABASE_URL=";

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

  const key = value
    .trim()
    .replace(/^["']|["']$/g, "");

  return key || null;
}

export function isSupabaseConfigured(): boolean {
  const url = normalizeSupabaseUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );

  const anonKey = normalizeSupabaseKey(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  return Boolean(url && anonKey);
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const supabaseUrl = normalizeSupabaseUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );

  const anonKey = normalizeSupabaseKey(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  if (!supabaseUrl || !anonKey) {
    console.error(
      "Supabase do navegador não configurado corretamente.",
      {
        hasValidUrl: Boolean(supabaseUrl),
        hasAnonKey: Boolean(anonKey),
      },
    );

    return null;
  }

  if (!browserClient) {
    browserClient = createClient(
      supabaseUrl,
      anonKey,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      },
    );
  }

  return browserClient;
}