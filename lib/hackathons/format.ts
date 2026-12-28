/**
 * lib/hackathons/format.ts
 * Formato de premios compartido por las tarjetas y el modal de detalle.
 */

export const UNVERIFIED_PRIZE_LABEL = "No verificado";

/** true si el importe se puede comparar como dólares (moneda informada, en USD y verificado). */
export function isUsdPrize(amount: number | null | undefined, currency?: string | null, unverified?: boolean | null): boolean {
    return Boolean(!unverified && amount && amount > 0 && currency?.trim().toUpperCase() === "USD");
}

/** "$5.000" · "5.000 EUR" · "No especificado" · "No verificado" */
export function formatPrize(amount: number | null | undefined, currency?: string | null, unverified?: boolean | null): string {
    if (unverified) return UNVERIFIED_PRIZE_LABEL;
    if (!amount || amount <= 0) return "No especificado";
    const grouped = Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    const code = currency?.trim().toUpperCase();
    return !code || code === "USD" || code === "$" ? `$${grouped}` : `${grouped} ${code}`;
}

// ── Fechas de cierre ────────────────────────────────────────────────────────
// Una fecha de cierre llega de dos formas:
//   • "YYYY-MM-DD" (Devpost, Supabase): cierra al final de ese día del calendario.
//   • ISO con hora ("2026-12-22T02:59:00.000Z", DoraHacks y Devfolio): cierra en ese instante.
// Los días que faltan se cuentan en días de calendario de la zona horaria de quien mira
// (la del navegador), no en bloques de 24 h desde la hora UTC: así "Cierra hoy" no
// aparece la noche anterior ni una convocatoria abierta se da por cerrada a las 21:00.

/** Zona para lo que se calcula en el servidor (no conoce la del usuario). Configurable. */
export const SERVER_TIME_ZONE = process.env.NEXT_PUBLIC_DEFAULT_TIME_ZONE || "America/Sao_Paulo";

const DAY_MS = 86_400_000;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Día de calendario (número de días desde 1970-01-01) de un instante, en la zona dada o en la local. */
function calendarDay(at: Date, timeZone?: string): { day: number; y: number; m: number; d: number } {
    let y: number, m: number, d: number;
    if (timeZone) {
        const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
        const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
        y = get("year"); m = get("month") - 1; d = get("day");
    } else {
        y = at.getFullYear(); m = at.getMonth(); d = at.getDate();
    }
    return { day: Math.round(Date.UTC(y, m, d) / DAY_MS), y, m, d };
}

function hourMinute(at: Date, timeZone?: string): string {
    return new Intl.DateTimeFormat("es-ES", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(at);
}

export interface Closing {
    label: string;
    urgent: boolean;
    closed: boolean;
    /** Días de calendario que faltan (0 = cierra hoy); null sin fecha o ya cerrada. */
    days: number | null;
    /** "21 dic 2026" en la zona de quien mira; "" sin fecha. */
    date: string;
    /** "23:59" cuando la fuente da la hora exacta; "" si solo hay día. */
    time: string;
}

/**
 * "Cierra hoy" · "Cierra mañana" · "Cierra en 5 días" · "Cerrada"; urgente si faltan menos de 3 días.
 * Sin timeZone usa la zona local (en el navegador, la del usuario).
 */
export function describeClosing(deadline: string | null | undefined, now: Date = new Date(), timeZone?: string): Closing {
    const none: Closing = { label: "Sin fecha de cierre", urgent: false, closed: false, days: null, date: "", time: "" };
    const raw = deadline?.trim() ?? "";
    if (!raw) return none;

    const today = calendarDay(now, timeZone).day;
    let close: { day: number; y: number; m: number; d: number };
    let closed: boolean;
    let time = "";

    const dateOnly = raw.match(DATE_ONLY);
    if (dateOnly) {
        const y = Number(dateOnly[1]), m = Number(dateOnly[2]) - 1, d = Number(dateOnly[3]);
        close = { day: Math.round(Date.UTC(y, m, d) / DAY_MS), y, m, d };
        closed = today > close.day;
    } else {
        const at = new Date(raw);
        if (Number.isNaN(at.getTime())) return none;
        close = calendarDay(at, timeZone);
        closed = at.getTime() <= now.getTime();
        time = hourMinute(at, timeZone);
    }

    const date = `${close.d} ${MONTHS_ES[close.m]} ${close.y}`;
    if (closed) return { label: "Cerrada", urgent: false, closed: true, days: null, date, time };
    const days = Math.max(0, close.day - today);
    const label = days === 0 ? "Cierra hoy" : days === 1 ? "Cierra mañana" : `Cierra en ${days} días`;
    return { label, urgent: days < 3, closed: false, days, date, time };
}

/** true mientras la convocatoria siga abierta para alguien en cualquier zona horaria (para filtrar en el servidor). */
export function isStillOpenSomewhere(deadline: string | null | undefined, now: Date = new Date()): boolean {
    const raw = deadline?.trim() ?? "";
    if (!raw) return false;
    const dateOnly = raw.match(DATE_ONLY);
    // El último lugar donde termina un día es UTC-12: el día D termina ahí a las D+1 12:00 UTC.
    const end = dateOnly
        ? Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]) + 1, 12)
        : new Date(raw).getTime();
    return !Number.isNaN(end) && end > now.getTime();
}

/**
 * true si la convocatoria aún no abre inscripciones (fecha de apertura en el futuro).
 * Sin fecha o con una inválida devuelve false: no se oculta nada por falta de datos.
 */
export function opensLater(opensAt: string | null | undefined, now: Date = new Date()): boolean {
    const raw = opensAt?.trim() ?? "";
    if (!raw) return false;
    const at = new Date(raw).getTime();
    return !Number.isNaN(at) && at > now.getTime();
}

/** Para guardar en una columna `date`: el día UTC de la fecha de cierre ("YYYY-MM-DD"). */
export function deadlineDateUtc(deadline: string | null | undefined): string | null {
    const raw = deadline?.trim() ?? "";
    if (!raw) return null;
    if (DATE_ONLY.test(raw)) return raw;
    const at = new Date(raw);
    return Number.isNaN(at.getTime()) ? null : at.toISOString().slice(0, 10);
}
