"use client";

/**
 * Botón "Verificar wallet": firma un reto SEP-53 con Freighter para probar
 * que la wallet Stellar es del usuario. No mueve fondos.
 */
import { useState } from "react";
import { motion } from "framer-motion";
import { Loader2, ShieldCheck } from "lucide-react";
import { requestWalletChallengeAction, verifyWalletAction } from "@/app/actions/walletAuth";

interface VerifyWalletButtonProps {
    /** Wallet guardada en WalletContext; si Freighter tiene otra, se avisa. */
    expectedAddress?: string | null;
    onVerified?: (address: string) => void;
    className?: string;
}

function errorText(e: unknown, fallback: string): string {
    if (typeof e === "string" && e) return e;
    if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") {
        return (e as { message: string }).message;
    }
    return fallback;
}

/** Freighter devuelve la firma como string base64 o como Buffer según la versión. */
function signatureToBase64(sig: unknown): string | null {
    if (typeof sig === "string" && sig.length > 0) return sig;
    let bytes: Uint8Array | null = null;
    if (sig instanceof Uint8Array) bytes = sig;
    else if (sig && typeof sig === "object" && "data" in sig && Array.isArray((sig as { data: unknown }).data)) {
        bytes = Uint8Array.from((sig as { data: number[] }).data);
    }
    if (!bytes) return null;
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function VerifyWalletButton({ expectedAddress, onVerified, className = "" }: VerifyWalletButtonProps) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleVerify = async () => {
        setBusy(true);
        setError(null);
        try {
            const freighter = await import("@stellar/freighter-api");

            const conn = await freighter.isConnected();
            if (conn.error || !conn.isConnected) {
                setError("Instala o desbloquea la extensión Freighter para verificar tu wallet.");
                return;
            }

            const access = await freighter.requestAccess();
            if (access.error || !access.address) {
                setError(errorText(access.error, "Freighter no compartió la dirección."));
                return;
            }
            const address = access.address;
            if (expectedAddress && address !== expectedAddress) {
                setError(`Freighter tiene activa ${short(address)}, pero tu wallet guardada es ${short(expectedAddress)}. Cambia de cuenta en Freighter o actualiza tu wallet en Configuración.`);
                return;
            }

            const challenge = await requestWalletChallengeAction(address);
            if (challenge.error !== undefined) {
                setError(challenge.error);
                return;
            }

            const signed = await freighter.signMessage(challenge.message, { address });
            if (signed.error) {
                setError(errorText(signed.error, "Firma cancelada."));
                return;
            }
            const signature = signatureToBase64(signed.signedMessage);
            if (!signature) {
                setError("Freighter no devolvió la firma.");
                return;
            }

            const result = await verifyWalletAction(challenge.token, signature);
            if (!result.success) {
                setError(result.error);
                return;
            }
            onVerified?.(result.address);
        } catch (e: unknown) {
            setError(errorText(e, "No se pudo verificar la wallet."));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={`flex flex-col gap-2 ${className}`}>
            <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={handleVerify}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm bg-accent/15 text-accent border border-accent/30 hover:bg-accent/25 transition-colors disabled:opacity-60"
            >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {busy ? "Esperando firma en Freighter…" : "Verificar wallet con Freighter"}
            </motion.button>
            {error && <p className="text-xs text-red-400 leading-snug">{error}</p>}
        </div>
    );
}

export default VerifyWalletButton;
