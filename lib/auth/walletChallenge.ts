/**
 * lib/auth/walletChallenge.ts
 * Reto de propiedad de wallet Stellar y token de sesión. Lógica pura (testeable).
 *
 * 1. createChallenge(address)  → { message, token }  (el usuario firma `message` con Freighter)
 * 2. verifyChallenge(token, firma) → address si la firma SEP-53 es válida y no caducó
 * 3. createSessionToken(address) → cookie httpOnly; readSessionToken(cookie) → address
 */
import { randomBytes } from "node:crypto";
import { isValidStellarAddress, verifySep53 } from "./sep53";
import { signToken, verifyToken } from "./signedToken";

export const CHALLENGE_TTL_MS = 5 * 60 * 1000;          // 5 minutos para firmar
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;  // 7 días de sesión

export function buildChallengeMessage(address: string, nonce: string, expiresAt: number, domain: string): string {
    return [
        "Xiimalab: verificar que esta wallet es tuya.",
        "Esta firma no mueve fondos ni autoriza transacciones.",
        "Fírmala solo si estás en este dominio:",
        "",
        `Dominio: ${domain}`,
        `Wallet: ${address}`,
        `Nonce: ${nonce}`,
        `Caduca: ${new Date(expiresAt).toISOString()}`,
    ].join("\n");
}

export function createChallenge(address: string, secret: string, domain: string, now: number = Date.now()) {
    if (!isValidStellarAddress(address)) throw new Error("Dirección Stellar inválida");
    const nonce = randomBytes(16).toString("hex");
    const exp = now + CHALLENGE_TTL_MS;
    return {
        message: buildChallengeMessage(address, nonce, exp, domain),
        token: signToken({ kind: "challenge", address, nonce, exp, domain }, secret),
    };
}

/** Devuelve la dirección verificada, o null. */
export function verifyChallenge(
    token: string,
    signature: string,
    secret: string,
    domain: string,
    now: number = Date.now(),
): string | null {
    const p = verifyToken(token, secret);
    if (!p || p.kind !== "challenge") return null;
    const { address, nonce, exp } = p;
    if (typeof address !== "string" || typeof nonce !== "string" || typeof exp !== "number") return null;
    if (p.domain !== domain) return null;
    if (now > exp) return null;
    const message = buildChallengeMessage(address, nonce, exp, domain);
    return verifySep53(address, message, signature) ? address : null;
}

export function createSessionToken(address: string, secret: string, now: number = Date.now()): string {
    return signToken({ kind: "session", address, exp: now + SESSION_TTL_MS }, secret);
}

export function readSessionToken(token: string | undefined, secret: string, now: number = Date.now()): string | null {
    if (!token) return null;
    const p = verifyToken(token, secret);
    if (!p || p.kind !== "session") return null;
    if (typeof p.address !== "string" || typeof p.exp !== "number" || now > p.exp) return null;
    return isValidStellarAddress(p.address) ? p.address : null;
}
