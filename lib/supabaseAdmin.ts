/**
 * lib/supabaseAdmin.ts — SOLO SERVIDOR.
 * Cliente con la service role key: ignora RLS. Úsalo únicamente en server actions
 * o rutas API, y siempre después de verificar al usuario (p. ej. getVerifiedAddress()).
 * Nunca lo importes desde un componente "use client".
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

if (typeof window !== "undefined") {
    throw new Error("lib/supabaseAdmin solo puede usarse en el servidor");
}

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export const supabaseAdmin: SupabaseClient | null =
    url && serviceKey
        ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
        : null;
