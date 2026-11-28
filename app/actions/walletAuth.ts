"use server";

/**
 * Verificación de propiedad de wallet Stellar (SEP-53 con Freighter).
 * Flujo: requestWalletChallengeAction → el usuario firma en Freighter → verifyWalletAction.
 */
import { headers } from "next/headers";
import { createChallenge, verifyChallenge } from "@/lib/auth/walletChallenge";
import { isValidStellarAddress } from "@/lib/auth/sep53";
import {
    clearVerifiedSession,
    getSessionSecret,
    getVerifiedAddress,
    setVerifiedSession,
} from "@/lib/auth/session";

/** Dominio de la petición: el reto solo vale en el mismo dominio donde se emitió. */
function requestDomain(): string {
    const h = headers();
    return (h.get("x-forwarded-host") ?? h.get("host") ?? "xiimalab").split(",")[0].trim().toLowerCase();
}

type ChallengeResult = { message: string; token: string; error?: undefined } | { error: string };
type VerifyResult = { success: true; address: string } | { success: false; error: string };

export async function requestWalletChallengeAction(address: string): Promise<ChallengeResult> {
    const secret = getSessionSecret();
    if (!secret) return { error: "La verificación de wallet no está configurada en el servidor" };
    if (!isValidStellarAddress(address)) return { error: "Dirección Stellar inválida" };
    return createChallenge(address, secret, requestDomain());
}

export async function verifyWalletAction(token: string, signature: string): Promise<VerifyResult> {
    const secret = getSessionSecret();
    if (!secret) return { success: false, error: "La verificación de wallet no está configurada en el servidor" };
    if (typeof token !== "string" || typeof signature !== "string") {
        return { success: false, error: "Datos de verificación incompletos" };
    }
    const address = verifyChallenge(token, signature, secret, requestDomain());
    if (!address) return { success: false, error: "Firma inválida o caducada. Vuelve a intentarlo." };
    setVerifiedSession(address, secret);
    return { success: true, address };
}

export async function getVerifiedWalletAction(): Promise<{ address: string | null }> {
    return { address: getVerifiedAddress() };
}

export async function logoutWalletAction(): Promise<{ success: true }> {
    clearVerifiedSession();
    return { success: true };
}
