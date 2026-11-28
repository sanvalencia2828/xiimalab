"use server";

import { getVerifiedAddress } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type ApplyResult =
    | { success: true; address: string }
    | { success: false; error: string; needsVerification?: boolean };

/** Tope de hackatones registrados por wallet (evita inflar la fila). */
const MAX_APPLICATIONS = 200;

/**
 * Registra que el usuario aplicó a un hackatón.
 * La wallet sale de la sesión verificada por firma (SEP-53), nunca del cliente.
 *
 * Esta acción NO marca is_completed: esa columna dispara pagos en
 * engine/payout_manager.py y debe ponerla el validador cuando se cumplan los hitos
 * reales (aura + aplicación verificada), no un clic.
 *
 * @param expectedAddress wallet que muestra la UI; si no coincide con la sesión, se pide verificar de nuevo.
 */
export async function applyToHackathonAction(hackathonId: string, expectedAddress?: string | null): Promise<ApplyResult> {
    if (!hackathonId || typeof hackathonId !== "string" || hackathonId.length > 128) {
        return { success: false, error: "Hackatón inválido" };
    }

    const studentAddress = getVerifiedAddress();
    if (!studentAddress || (expectedAddress && expectedAddress !== studentAddress)) {
        return { success: false, error: "Verifica tu wallet para registrar el hito", needsVerification: true };
    }

    if (!supabaseAdmin) {
        return { success: false, error: "Configuración de base de datos incompleta" };
    }

    try {
        // 0. El hackatón debe existir en la base
        const { data: hackathon, error: hackathonError } = await supabaseAdmin
            .from("hackathons")
            .select("id")
            .eq("id", hackathonId)
            .maybeSingle();
        if (hackathonError) {
            console.error("Error validating hackathon:", hackathonError);
            return { success: false, error: "Error de conexión con la base de datos" };
        }
        if (!hackathon) {
            return { success: false, error: "Hackatón no encontrado" };
        }

        // 1. Progreso actual del usuario verificado
        const { data: progress, error: fetchError } = await supabaseAdmin
            .from("user_skills_progress")
            .select("hackathons_applied")
            .eq("student_address", studentAddress)
            .maybeSingle();

        if (fetchError) {
            console.error("Error fetching progress:", fetchError);
            return { success: false, error: "Error de conexión con la base de datos" };
        }

        const currentArray: string[] = Array.isArray(progress?.hackathons_applied)
            ? (progress.hackathons_applied as unknown[]).filter((x): x is string => typeof x === "string")
            : [];

        if (currentArray.includes(hackathonId)) {
            return { success: false, error: "Ya aplicaste a este hackathon" };
        }

        if (currentArray.length >= MAX_APPLICATIONS) {
            return { success: false, error: "Alcanzaste el máximo de hackatones registrados" };
        }

        const newArray = [...currentArray, hackathonId];

        // 2. Guardar con la service role (RLS no permite escrituras con la anon key)
        const { error: upsertError } = await supabaseAdmin
            .from("user_skills_progress")
            .upsert(
                {
                    student_address: studentAddress,
                    hackathons_applied: newArray,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: "student_address" },
            );

        if (upsertError) {
            console.error("Error updating progress:", upsertError);
            return { success: false, error: "No se pudo registrar el hito" };
        }

        return { success: true, address: studentAddress };
    } catch (err: unknown) {
        console.error("Action error:", err);
        return { success: false, error: "Error interno del servidor" };
    }
}
