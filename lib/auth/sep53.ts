/**
 * lib/auth/sep53.ts
 * Verificación de mensajes firmados con SEP-53 (Stellar Signed Message).
 * firma = ed25519(sha256("Stellar Signed Message:\n" + mensaje))
 * Lógica pura y sin dependencias de Next.js, para poder testearla.
 */
import { createHash } from "node:crypto";
import { Keypair, StrKey } from "@stellar/stellar-sdk";

export const SEP53_PREFIX = "Stellar Signed Message:\n";

export function isValidStellarAddress(address: string): boolean {
    return typeof address === "string" && StrKey.isValidEd25519PublicKey(address);
}

export function sep53Hash(message: string): Buffer {
    return createHash("sha256")
        .update(Buffer.from(SEP53_PREFIX + message, "utf8"))
        .digest();
}

/** Acepta la firma en base64 (Freighter) o en hex. Devuelve null si no son 64 bytes. */
export function decodeSignature(signature: string): Buffer | null {
    const trimmed = signature.trim();
    const asHex = /^[0-9a-fA-F]{128}$/.test(trimmed) ? Buffer.from(trimmed, "hex") : null;
    if (asHex) return asHex;
    const asB64 = Buffer.from(trimmed, "base64");
    return asB64.length === 64 ? asB64 : null;
}

export function verifySep53(address: string, message: string, signature: string): boolean {
    if (!isValidStellarAddress(address)) return false;
    const sig = decodeSignature(signature);
    if (!sig) return false;
    try {
        return Keypair.fromPublicKey(address).verify(sep53Hash(message), sig);
    } catch {
        return false;
    }
}
