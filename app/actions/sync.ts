"use server";
import { BACKEND_UNAVAILABLE, getApiBase } from "@/lib/api";
// getApiBase() called inside each function to avoid module-level null

import { revalidatePath } from "next/cache";

export type SyncResult = { status: string; message?: string; [key: string]: unknown };

export async function syncHackathons(): Promise<SyncResult> {
    const apiUrl = getApiBase();
    if (!apiUrl) return { status: "error", message: BACKEND_UNAVAILABLE };
    
    try {
        const response = await fetch(`${apiUrl}/hackathons/sync`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
        });

        if (!response.ok) {
            throw new Error(`Sync failed with status: ${response.status}`);
        }

        const data = (await response.json()) as SyncResult;
        
        // Revalidate the hackatones page to show new data
        revalidatePath("/hackatones");
        
        return data;
    } catch (error) {
        console.error("Error triggering manual sync:", error);
        return { status: "error", message: error instanceof Error ? error.message : "Unknown error" };
    }
}
