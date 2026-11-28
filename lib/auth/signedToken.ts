/**
 * lib/auth/signedToken.ts
 * Tokens firmados con HMAC-SHA256: `<payload base64url>.<firma base64url>`.
 * Sin estado: el servidor solo necesita WALLET_SESSION_SECRET.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

function hmac(data: string, secret: string): Buffer {
    return createHmac("sha256", secret).update(data).digest();
}

export function signToken(payload: Record<string, unknown>, secret: string): string {
    const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    return `${body}.${hmac(body, secret).toString("base64url")}`;
}

export function verifyToken(token: string, secret: string): Record<string, unknown> | null {
    if (typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expected = hmac(body, secret);
    const given = Buffer.from(sig, "base64url");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    try {
        const parsed: unknown = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : null;
    } catch {
        return null;
    }
}
