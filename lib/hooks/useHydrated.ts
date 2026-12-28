"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * false en el servidor y durante la hidratación; true justo después, ya en el navegador.
 * Sirve para textos que dependen de la hora y la zona horaria del usuario ("Cierra hoy"):
 * el servidor corre en UTC, así que su cuenta puede ir un día por delante en América.
 * Con suppressHydrationWarning React se quedaba con el texto del servidor; así se recalcula.
 */
export function useHydrated(): boolean {
    return useSyncExternalStore(subscribe, () => true, () => false);
}
