/**
 * lib/projects/hackathonMatch.ts
 * Recomendación de hackatones por proyecto, según sus temas (no su stack ni el match_score del perfil).
 */
import { isUsdPrize } from "@/lib/hackathons/format";
import { hackathonTagKeys } from "@/lib/hackathons/tags";
import { isSpecificTheme, matchThemes, type ProjectTheme } from "@/lib/projects/themes";
import type { AggregatedHackathon } from "@/lib/types";

const THEME_POINTS = 30;
const GENERIC_POINTS = 5;
const URGENCY_POINTS = 3;
const URGENT_DAYS = 14;
const MAX_PRIZE_POINTS = 2;
const PRIZE_CAP_USD = 50_000;

const OPEN_ENDED = "open ended";
const GENERIC_TAGS = [OPEN_ENDED, "web", "beginner friendly"];

export interface ProjectHackathonMatch {
    hackathon: AggregatedHackathon;
    /** Temas del proyecto con los que coincide, incluido "ia" aunque no sume como específico */
    themes: ProjectTheme[];
    score: number;
}

export interface ProjectHackathonMatches {
    /** Coinciden con al menos un tema específico del proyecto */
    matches: ProjectHackathonMatch[];
    /** Abiertas a cualquier proyecto; solo si `matches` está vacío */
    openToAny: AggregatedHackathon[];
}

export function daysUntil(deadline: string, now: Date = new Date()): number {
    return Math.ceil((new Date(deadline).getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function scoreHackathon(hackathon: AggregatedHackathon, projectThemes: ProjectTheme[], now: Date): ProjectHackathonMatch {
    const themes = matchThemes(hackathon, projectThemes);
    const specific = themes.filter(isSpecificTheme).length;
    const isGeneric = themes.length > specific || hackathonTagKeys(hackathon).some((t) => GENERIC_TAGS.includes(t));
    const prizePoints = isUsdPrize(hackathon.prize_pool, hackathon.prize_currency, hackathon.prize_unverified)
        ? (Math.min(hackathon.prize_pool, PRIZE_CAP_USD) / PRIZE_CAP_USD) * MAX_PRIZE_POINTS
        : 0;
    const score =
        specific * THEME_POINTS +
        (isGeneric ? GENERIC_POINTS : 0) +
        (daysUntil(hackathon.deadline, now) <= URGENT_DAYS ? URGENCY_POINTS : 0) +
        prizePoints;
    return { hackathon, themes, score };
}

/** Hasta 5 hackatones abiertas para los temas de un proyecto o, si no hay ninguna, hasta 3 abiertas a cualquier proyecto. */
export function matchHackathons(
    hackathons: AggregatedHackathon[],
    projectThemes: ProjectTheme[],
    now: Date = new Date(),
): ProjectHackathonMatches {
    const scored = hackathons
        .filter((h) => daysUntil(h.deadline, now) > 0)
        .map((h) => scoreHackathon(h, projectThemes, now))
        .sort((a, b) => b.score - a.score || a.hackathon.deadline.localeCompare(b.hackathon.deadline));

    const matches = scored.filter((m) => m.themes.some(isSpecificTheme)).slice(0, 5);
    const openToAny = matches.length > 0
        ? []
        : scored.map((m) => m.hackathon).filter((h) => hackathonTagKeys(h).includes(OPEN_ENDED)).slice(0, 3);
    return { matches, openToAny };
}
