/**
 * lib/projects/themes.ts
 * Palabras clave por tema de proyecto, buscadas en el título y las etiquetas de cada hackatón.
 * Siempre palabra completa (con plural en -s): "base" no coincide con "Databases" ni "ar" con "March".
 * En minúsculas y sin puntuación ("ar/vr" llega como "ar vr").
 */
import { hackathonTagKeys, tagKey } from "@/lib/hackathons/tags";

const THEME_KEYWORDS = {
    // "ia" es la clave canónica que devuelve tags.ts para "Machine Learning/AI", "AI/ML"…
    ia: ["ia", "ai", "ml", "machine learning", "artificial intelligence", "llm", "genai", "generative ai", "agent"],
    agents: ["agent", "agentic", "mcp"],
    "computer-vision": ["computer vision", "opencv", "image", "image processing", "photo", "video"],
    "social-media": ["social media", "instagram", "tiktok"],
    creators: ["creator", "content creation", "influencer"],
    design: ["design", "ux", "ui", "figma"],
    gaming: ["gaming", "game", "gamefi"],
    chatbot: ["chatbot", "conversational", "virtual assistant", "companion"],
    social: ["social"],
    sustainability: ["sustainability", "sustainable", "climate", "green", "environment", "regen", "regenerative", "refi", "energy"],
    education: ["education", "edtech", "elearning", "e learning"],
    blockchain: ["blockchain", "web3", "crypto", "onchain", "on chain", "smart contract", "dapp", "solidity", "ethereum", "evm"],
    solana: ["solana", "superteam", "colosseum"],
    base: ["base"],
    defi: ["defi", "dex", "liquidity", "lending", "yield", "amm"],
    trading: ["trading", "trader", "quant", "market"],
    stablecoins: ["stablecoin", "usdc", "usdt"],
    fintech: ["fintech", "payment", "banking", "finance"],
    data: ["data", "dataset", "analytics"],
    "open-data": ["open data", "public data", "open government"],
    geo: ["map", "geo", "gis", "gnss", "gps", "geospatial", "earth observation", "location", "mapping", "mobility", "urban", "smart city", "smart cities"],
    "smart-city": ["smart city", "smart cities", "cities", "urban", "civic tech", "govtech"],
    logistics: ["logistics", "supply chain", "delivery", "fleet", "transport", "transportation"],
    wearables: ["wearable", "glasses", "smart glasses", "ar", "xr", "hardware", "iot"],
    hardware: ["hardware", "iot", "embedded", "robotics", "arduino", "raspberry pi"],
    messaging: ["messaging", "messenger", "chat", "telegram", "whatsapp", "discord", "notification"],
    productivity: ["productivity", "workflow"],
} satisfies Record<string, string[]>;

export type ProjectTheme = keyof typeof THEME_KEYWORDS;

// Tan común en el feed que no distingue un proyecto de otro
const GENERIC_THEME: ProjectTheme = "ia";

export function isSpecificTheme(theme: ProjectTheme): boolean {
    return theme !== GENERIC_THEME;
}

// Espacios alrededor para comparar palabras completas con includes()
function toWords(text: string): string {
    return ` ${text.replace(/[^a-z0-9ß-ɏ]+/g, " ").trim()} `;
}

/** De los temas dados, los que aparecen en el título o las etiquetas de la hackatón. */
export function matchThemes(hackathon: { title: string; tags?: string[] | null }, themes: ProjectTheme[]): ProjectTheme[] {
    const texts = [tagKey(hackathon.title), ...hackathonTagKeys(hackathon)].map(toWords);
    return themes.filter((theme) =>
        THEME_KEYWORDS[theme].some((kw) => texts.some((t) => t.includes(` ${kw} `) || t.includes(` ${kw}s `))),
    );
}
