import { describe, expect, it } from "vitest";
import { PROJECTS } from "./data";
import { HACKATHONS } from "./hackathonMatch.fixture";
import { matchHackathons } from "./hackathonMatch";
import { matchThemes, type ProjectTheme } from "./themes";

const NOW = new Date("2026-12-01T12:00:00Z");

const themesOf = (prefix: string): ProjectTheme[] => {
    const themes = PROJECTS.find((p) => p.title.startsWith(prefix))?.themes;
    if (!themes) throw new Error(`Sin temas: ${prefix}`);
    return themes;
};
const match = (themes: ProjectTheme[], hackathons = HACKATHONS) => matchHackathons(hackathons, themes, NOW);
const topIds = (prefix: string) => match(themesOf(prefix)).matches.map((m) => m.hackathon.id);
const byTitle = (prefix: string) => {
    const found = HACKATHONS.find((h) => h.title.startsWith(prefix));
    if (!found) throw new Error(`No está en el fixture: ${prefix}`);
    return found;
};

describe("matchHackathons", () => {
    it("da un top distinto a Rastreador, Pulsar Radar y Regen-Buddy", () => {
        const tops = ["Rastreador", "Pulsar Radar", "Regen-Buddy"].map(topIds);
        for (const top of tops) expect(top.length).toBeGreaterThan(0);
        // Como conjuntos: las mismas hackatones en otro orden también serían un fallo
        expect(new Set(tops.map((t) => [...t].sort().join())).size).toBe(3);
    });

    it("pone primero la que comparte más temas y dice cuáles", () => {
        const [first] = match(themesOf("Rastreador")).matches;
        expect(first.hackathon.title).toMatch(/^GNSS/);
        expect(first.themes).toEqual(["geo", "data", "smart-city"]);
    });

    it.each(["Web", "Open Ended", "Beginner Friendly", "Machine Learning/AI"])(
        "no recomienda una hackatón que solo tiene %s",
        (tag) => {
            const only = { ...byTitle("Fanshawe"), tags: [tag] };
            for (const p of PROJECTS) expect(match(p.themes ?? [], [only]).matches).toEqual([]);
        },
    );

    it("las etiquetas genéricas suman 5 como mucho, aunque haya varias", () => {
        const h = { ...byTitle("Reddit"), tags: ["Gaming"] };
        const generic = { ...h, tags: ["Gaming", "Web", "Open Ended", "Beginner Friendly", "Machine Learning/AI"] };
        const score = (x: typeof h) => match(["gaming", "ia"], [x]).matches[0].score;
        expect(score(generic) - score(h)).toBeCloseTo(5);
    });

    it("sin coincidencias ofrece hasta 3 abiertas a cualquier proyecto", () => {
        const { matches, openToAny } = match(["solana"]);
        expect(matches).toEqual([]);
        expect(openToAny.map((h) => h.title)).toEqual(["Silicon Valley Buildathon"]);
        const many = [1, 2, 3, 4].map((n) => ({ ...byTitle("Silicon"), id: String(n) }));
        expect(match(["solana"], many).openToAny).toHaveLength(3);
        expect(match(["gaming"]).openToAny).toEqual([]);
    });

    it("ignora match_score y las hackatones cerradas", () => {
        const reddit = byTitle("Reddit");
        const [base] = match(["gaming"], [reddit]).matches;
        expect(match(["gaming"], [{ ...reddit, match_score: 100 }]).matches[0].score).toBe(base.score);
        expect(match(["gaming"], [{ ...reddit, deadline: "2026-11-30" }]).matches).toEqual([]);
    });
});

describe("matchThemes", () => {
    it("cuenta Machine Learning/AI como ia", () => {
        expect(matchThemes(byTitle("Fanshawe"), ["ia"])).toEqual(["ia"]);
    });

    it("compara palabras completas, con plural", () => {
        expect(matchThemes({ title: "March Maintenance Hack" }, ["ia", "wearables"])).toEqual([]);
        expect(matchThemes({ title: "Programming index", tags: ["Databases", "Logistics"] }, ["base", "defi", "geo"])).toEqual([]);
        expect(matchThemes({ title: "Hack", tags: ["AR/VR", "Prediction Markets"] }, ["wearables", "trading"])).toEqual(["wearables", "trading"]);
    });
});
