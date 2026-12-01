import type { AggregatedHackathon } from "@/lib/types";

const hackathon = (
    source: string,
    id: string,
    title: string,
    deadline: string,
    tags: string[],
    prize_pool = 0,
    prize_currency: string | null = null,
): AggregatedHackathon => ({
    id: `${source}-${id}`,
    title,
    deadline,
    tags,
    prize_pool,
    prize_currency,
    source,
    source_url: null,
    match_score: 50,
    missing_skills: [],
    project_highlight: "",
});

/** Hackatones reales de /api/hackathons, capturadas el 2026-12-01. */
export const HACKATHONS: AggregatedHackathon[] = [
    hackathon("dorahacks", "satnav", "GNSS 4 for Space Applications in Africa (G4-SAA)", "2026-12-17", ["GNSS", "Space Technologies", "Rural-Urban Divide", "Earth Observation data", "GNSS data", "ESRI", "esri africa geoportal"]),
    hackathon("devpost", "32282", "UrbanForge: Engineering Tomorrow's Cities", "2026-12-28", ["AR/VR", "Design", "Education"]),
    hackathon("dorahacks", "gnome-tavern", "Gnome Tavern Hackathon | Gno.land", "2026-12-18", ["Go", "Blockchain", "Smart Contracts", "Layer 1", "dApps", "AI", "DeFi", "Social"], 40000, "PAID IN GNOT"),
    hackathon("dorahacks", "reactive-omni-buildathon", "Reactive Omni Buildathon", "2026-12-05", ["Reactive Network", "DeFi", "Cross-chain", "AI", "Automation", "Solidity", "Base", "Unichain"], 5500, "USD"),
    hackathon("dorahacks", "delphi-agent-competition2", "Agent Arena Competition: Evidence Mining", "2026-12-11", ["AI Agents", "Prediction Markets", "Blockchain", "forecasting", "Delphi", "Gensyn"], 7250, "USD"),
    hackathon("devpost", "31644", "Reddit’s Game of the Day Hackathon", "2026-12-08", ["Beginner Friendly", "Gaming"], 35000, "USD"),
    hackathon("devpost", "31571", "Cloud9 x JetBrains: Sky's The Limit Hackathon 2026", "2027-01-12", ["Databases", "Gaming", "Machine Learning/AI"], 25000, "USD"),
    hackathon("devpost", "31797", "Green Shift Hacks", "2026-12-10", ["Beginner Friendly", "Social Good"], 125, "USD"),
    hackathon("devpost", "32060", "Silicon Valley Buildathon", "2026-12-15", ["Open Ended", "Beginner Friendly", "Low/No Code"], 500, "USD"),
    hackathon("devpost", "32246", "Fanshawe Hacks", "2026-12-03", ["Machine Learning/AI"]),
];
