import { describe, expect, it } from "vitest";
import { deadlineDateUtc, describeClosing, isStillOpenSomewhere, opensLater } from "./format";

const SP = "America/Sao_Paulo"; // UTC-3, sin horario de verano

describe("describeClosing (zona del usuario)", () => {
    it("no dice 'Cierra hoy' la noche anterior: 20 dic 22:00 en São Paulo ya es 21 dic en UTC", () => {
        const now = new Date("2026-12-21T01:00:00Z"); // 20 dic 22:00 en São Paulo
        expect(describeClosing("2026-12-21", now, SP).label).toBe("Cierra mañana");
        expect(describeClosing("2026-12-21", now, "UTC").label).toBe("Cierra hoy"); // lo que veía el servidor
    });

    it("una fecha sin hora sigue abierta todo su día local, también después de las 21:00", () => {
        const now = new Date("2026-12-22T02:30:00Z"); // 21 dic 23:30 en São Paulo
        const c = describeClosing("2026-12-21", now, SP);
        expect(c.closed).toBe(false);
        expect(c.label).toBe("Cierra hoy");
    });

    it("una fecha sin hora se da por cerrada al día siguiente", () => {
        const now = new Date("2026-12-22T03:00:00Z"); // 22 dic 00:00 en São Paulo
        expect(describeClosing("2026-12-21", now, SP)).toMatchObject({ closed: true, label: "Cerrada", days: null });
    });

    it("con hora exacta cuenta el día local del cierre, no el día UTC", () => {
        // DoraHacks: cierra el 21 dic a las 23:59 de São Paulo = 22 dic 02:59 UTC
        const deadline = "2026-12-22T02:59:00.000Z";
        const c = describeClosing(deadline, new Date("2026-12-21T12:00:00Z"), SP);
        expect(c).toMatchObject({ label: "Cierra hoy", days: 0, time: "23:59", date: "21 dic 2026" });
    });

    it("con hora exacta se cierra en ese instante", () => {
        const deadline = "2026-12-18T01:00:00.000Z"; // 17 dic 22:00 en São Paulo
        expect(describeClosing(deadline, new Date("2026-12-18T00:59:00Z"), SP).closed).toBe(false);
        expect(describeClosing(deadline, new Date("2026-12-18T01:00:00Z"), SP).closed).toBe(true);
    });

    it("cuenta días de calendario y marca urgente por debajo de 3", () => {
        const now = new Date("2026-12-21T15:00:00Z");
        expect(describeClosing("2026-12-23", now, SP)).toMatchObject({ label: "Cierra en 2 días", urgent: true, days: 2 });
        expect(describeClosing("2026-12-30", now, SP)).toMatchObject({ label: "Cierra en 9 días", urgent: false });
    });

    it("sin fecha o con fecha inválida", () => {
        expect(describeClosing("", new Date(), SP).label).toBe("Sin fecha de cierre");
        expect(describeClosing("no es fecha", new Date(), SP).label).toBe("Sin fecha de cierre");
        expect(describeClosing(null).closed).toBe(false);
    });
});

describe("isStillOpenSomewhere (filtro del servidor)", () => {
    it("no quita una convocatoria del día cuando en UTC ya es mañana", () => {
        expect(isStillOpenSomewhere("2026-12-21", new Date("2026-12-22T02:30:00Z"))).toBe(true);
    });
    it("la quita cuando el día terminó en todas las zonas", () => {
        expect(isStillOpenSomewhere("2026-12-21", new Date("2026-12-22T12:00:00Z"))).toBe(false);
    });
    it("con hora exacta, hasta ese instante", () => {
        expect(isStillOpenSomewhere("2026-12-22T02:59:00.000Z", new Date("2026-12-22T02:58:00Z"))).toBe(true);
        expect(isStillOpenSomewhere("2026-12-22T02:59:00.000Z", new Date("2026-12-22T03:00:00Z"))).toBe(false);
    });
});

describe("deadlineDateUtc (columna date de los snapshots)", () => {
    it("deja el día tal cual o toma el día UTC del instante", () => {
        expect(deadlineDateUtc("2026-12-21")).toBe("2026-12-21");
        expect(deadlineDateUtc("2026-12-22T02:59:00.000Z")).toBe("2026-12-22");
        expect(deadlineDateUtc("")).toBeNull();
    });
});

describe("opensLater (convocatorias que aún no abren)", () => {
    const now = new Date("2026-12-21T12:00:00Z");
    it("oculta las que abren en el futuro, como una que abre el 25 dic", () => {
        expect(opensLater("2026-12-25T00:00:00.000Z", now)).toBe(true);
    });
    it("no oculta las ya abiertas ni las que no traen fecha", () => {
        expect(opensLater("2026-12-01T00:00:00.000Z", now)).toBe(false);
        expect(opensLater("", now)).toBe(false);
        expect(opensLater("no es fecha", now)).toBe(false);
    });
});
