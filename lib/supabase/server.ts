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

function normalizeKey(
  value: string | undefined,
  possiblePrefixes: string[] = [],
): string | null {
  if (!value) {
    return null;
  }

  let key = value
    .trim()
    .replace(/^["']|["']$/g, "");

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

function getAuthorizationToken(
  value?: string | Request,
): string | null {
  if (!value) {
    return null;
  }

  if (typeof value === "string") {
    return value
      .trim()
      .replace(/^Bearer\s+/i, "") || null;
  }

  const authorization =
    value.headers.get("authorization");

  if (!authorization) {
    return null;
  }

  return authorization
    .trim()
    .replace(/^Bearer\s+/i, "") || null;
}

/**
 * Cliente administrativo.
 *
 * Use apenas em rotas do servidor.
 * Possui acesso privilegiado ao banco.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const supabaseUrl = normalizeSupabaseUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );

  const serviceKey = normalizeKey(
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    [
      "SUPABASE_SERVICE_ROLE_KEY=",
      "SUPABASE_SECRET_KEY=",
    ],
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

/**
 * Cliente autenticado com o token do usuário.
 *
 * Aceita:
 * - um objeto Request;
 * - um access token;
 * - ou nenhum argumento.
 */
export function getSupabaseAuthClient(
  requestOrAccessToken?: Request | string,
): SupabaseClient | null {
  const supabaseUrl = normalizeSupabaseUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );

  const anonKey = normalizeKey(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    [
      "NEXT_PUBLIC_SUPABASE_ANON_KEY=",
      "SUPABASE_ANON_KEY=",
    ],
  );

  if (!supabaseUrl || !anonKey) {
    console.error(
      "Supabase autenticado não configurado corretamente.",
      {
        hasValidUrl: Boolean(supabaseUrl),
        hasAnonKey: Boolean(anonKey),
      },
    );

    return null;
  }

  const accessToken = getAuthorizationToken(
    requestOrAccessToken,
  );

  return createClient(
    supabaseUrl,
    anonKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },

      ...(accessToken
        ? {
            global: {
              headers: {
                Authorization:
                  `Bearer ${accessToken}`,
              },
            },
          }
        : {}),
    },
  );
}