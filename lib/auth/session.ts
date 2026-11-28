/**
 * lib/auth/session.ts — SOLO SERVIDOR.
 * Lee y escribe la cookie de sesión de wallet verificada.
 */
import { cookies } from "next/headers";
import { SESSION_TTL_MS, createSessionToken, readSessionToken } from "./walletChallenge";

export const SESSION_COOKIE = "xiima_wallet_session";

/** Secreto HMAC. Devuelve null si falta o es demasiado corto (la verificación queda desactivada). */
export function getSessionSecret(): string | null {
    if (typeof window !== "undefined") throw new Error("lib/auth/session solo puede usarse en el servidor");
    const s = process.env.WALLET_SESSION_SECRET ?? "";
    return s.length >= 32 ? s : null;
}

/** Wallet Stellar verificada por firma en esta sesión, o null. */
export function getVerifiedAddress(): string | null {
    const secret = getSessionSecret();
    if (!secret) return null;
    return readSessionToken(cookies().get(SESSION_COOKIE)?.value, secret);
}

export function setVerifiedSession(address: string, secret: string): void {
    cookies().set(SESSION_COOKIE, createSessionToken(address, secret), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: Math.floor(SESSION_TTL_MS / 1000),
    });
}

export function clearVerifiedSession(): void {
    cookies().delete(SESSION_COOKIE);
}
