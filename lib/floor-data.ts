import "server-only";
import { DEFAULT_GRID, gridOf, NO_SECTION, place, type FloorTable, type Grid, type Placed } from "@/lib/floor";
import { supabaseAdmin } from "@/lib/supabase-admin";

export type FloorSection = { id: string; name: string; real: boolean; grid: Grid; tables: Placed[] };

// every section of the outlet (in tab order) with its floor size and its tables placed on it.
// Tables in no section → a "Main" tab (no sections at all) or an "Other" tab (sections exist).
export async function loadFloor(businessId: string): Promise<FloorSection[]> {
    const [{ data: sections }, { data: tables }] = await Promise.all([
        supabaseAdmin.from("table_sections").select("id, name, cols, rows").eq("business_id", businessId).order("sort_order").order("created_at"),
        supabaseAdmin
            .from("dining_tables")
            .select("id, label, section_id, pos_x, pos_y, shape, w, h")
            .eq("business_id", businessId)
            .eq("is_active", true)
            .order("sort_order")
            .order("label"),
    ]);
    const all = (tables ?? []) as FloorTable[];
    const known = new Set((sections ?? []).map((s) => s.id as string));

    const out: FloorSection[] = (sections ?? []).map((s) => {
        const grid = gridOf(s.cols, s.rows);
        return { id: s.id as string, name: s.name as string, real: true, grid, tables: place(all.filter((t) => t.section_id === s.id), grid) };
    });
    const loose = all.filter((t) => !t.section_id || !known.has(t.section_id));
    if (loose.length > 0 || out.length === 0) {
        out.push({
            id: NO_SECTION,
            name: out.length === 0 ? "Main" : "Other",
            real: false,
            grid: DEFAULT_GRID,
            tables: place(loose.map((t) => ({ ...t, section_id: null })), DEFAULT_GRID),
        });
    }
    return out;
}
