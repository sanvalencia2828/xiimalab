import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import { sep53Hash, verifySep53 } from "./sep53";
import {
    CHALLENGE_TTL_MS,
    createChallenge,
    createSessionToken,
    readSessionToken,
    verifyChallenge,
} from "./walletChallenge";

const SECRET = "x".repeat(40);
const DOMAIN = "xiimalab.vercel.app";
const signSep53 = (kp: Keypair, message: string) => kp.sign(sep53Hash(message)).toString("base64");

describe("verifySep53", () => {
    it("debería aceptar una firma SEP-53 válida", () => {
        const kp = Keypair.random();
        expect(verifySep53(kp.publicKey(), "hola", signSep53(kp, "hola"))).toBe(true);
    });
    it("debería rechazar la firma de otro mensaje o de otra wallet", () => {
        const kp = Keypair.random();
        expect(verifySep53(kp.publicKey(), "hola", signSep53(kp, "adios"))).toBe(false);
        expect(verifySep53(Keypair.random().publicKey(), "hola", signSep53(kp, "hola"))).toBe(false);
    });
    it("debería rechazar firmas mal formadas sin lanzar", () => {
        const kp = Keypair.random();
        expect(verifySep53(kp.publicKey(), "hola", "no-es-una-firma")).toBe(false);
        expect(verifySep53("GNOVALIDA", "hola", signSep53(kp, "hola"))).toBe(false);
    });
});

describe("reto de wallet", () => {
    it("debería verificar al dueño de la wallet", () => {
        const kp = Keypair.random();
        const { message, token } = createChallenge(kp.publicKey(), SECRET, DOMAIN, 1_000);
        expect(verifyChallenge(token, signSep53(kp, message), SECRET, DOMAIN, 2_000)).toBe(kp.publicKey());
    });
    it("debería rechazar si firma otra wallet", () => {
        const kp = Keypair.random();
        const { message, token } = createChallenge(kp.publicKey(), SECRET, DOMAIN, 1_000);
        expect(verifyChallenge(token, signSep53(Keypair.random(), message), SECRET, DOMAIN, 2_000)).toBeNull();
    });
    it("debería rechazar un reto caducado", () => {
        const kp = Keypair.random();
        const { message, token } = createChallenge(kp.publicKey(), SECRET, DOMAIN, 1_000);
        expect(verifyChallenge(token, signSep53(kp, message), SECRET, DOMAIN, 1_000 + CHALLENGE_TTL_MS + 1)).toBeNull();
    });
    it("debería rechazar un token manipulado o firmado con otro secreto", () => {
        const kp = Keypair.random();
        const { message, token } = createChallenge(kp.publicKey(), SECRET, DOMAIN, 1_000);
        expect(verifyChallenge(token, signSep53(kp, message), "y".repeat(40), DOMAIN, 2_000)).toBeNull();
        expect(verifyChallenge(token.replace(/^./, "A"), signSep53(kp, message), SECRET, DOMAIN, 2_000)).toBeNull();
    });
    it("debería rechazar un reto emitido para otro dominio", () => {
        const kp = Keypair.random();
        const { message, token } = createChallenge(kp.publicKey(), SECRET, "phishing.example", 1_000);
        expect(verifyChallenge(token, signSep53(kp, message), SECRET, DOMAIN, 2_000)).toBeNull();
    });
    it("debería incluir el dominio en el mensaje a firmar", () => {
        const kp = Keypair.random();
        const { message } = createChallenge(kp.publicKey(), SECRET, DOMAIN, 1_000);
        expect(message.includes(`Dominio: ${DOMAIN}`)).toBe(true);
    });
    it("debería lanzar con una dirección inválida", () => {
        expect(() => createChallenge("GNOVALIDA", SECRET, DOMAIN)).toThrow();
    });
});

describe("sesión", () => {
    it("debería devolver la dirección mientras no caduque", () => {
        const addr = Keypair.random().publicKey();
        const t = createSessionToken(addr, SECRET, 0);
        expect(readSessionToken(t, SECRET, 1_000)).toBe(addr);
        expect(readSessionToken(t, SECRET, 8 * 24 * 60 * 60 * 1000)).toBeNull();
    });
    it("no debería aceptar un token de reto como sesión", () => {
        const kp = Keypair.random();
        const { token } = createChallenge(kp.publicKey(), SECRET, DOMAIN, 0);
        expect(readSessionToken(token, SECRET, 1)).toBeNull();
    });
});
