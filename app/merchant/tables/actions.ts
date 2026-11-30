"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getBusiness } from "@/lib/business";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireManager } from "@/lib/staff";
import { clampPos, DEFAULT_GRID, gridOf, NO_SECTION, shapeOf, sizeOf } from "@/lib/floor";

const PAGE = "/merchant/tables";

// back to /tables with a toast
function back(kind: "msg" | "error", text: string, to: string = PAGE): never {
    revalidatePath(PAGE, "layout");
    const join = to.includes("?") ? "&" : "?";
    redirect(`${to}${join}${kind}=${encodeURIComponent(text)}&t=${Date.now()}`);
}

// the floor-plan editor (/merchant/tables/floor), on the section you were looking at
const FLOOR = "/merchant/tables/floor";
function floorAt(section: string) {
    return section ? `${FLOOR}?section=${encodeURIComponent(section)}` : FLOOR;
}

// a section id from a form → one of THIS shop's sections, or null (= no section)
async function ownSection(businessId: string, value: FormDataEntryValue | null): Promise<string | null> {
    const id = String(value ?? "");
    if (!id || id === NO_SECTION) return null;
    const { data } = await supabaseAdmin.from("table_sections").select("id").eq("business_id", businessId).eq("id", id).maybeSingle();
    return data?.id ?? null;
}

export async function addTable(formData: FormData) {
    await requireManager(); // owners/managers only
    const business = await getBusiness();
    if (!business) back("error", "Shop not found");

    const to = String(formData.get("back") ?? "") === "floor" ? floorAt(String(formData.get("section") ?? "")) : PAGE;
    const label = String(formData.get("label") ?? "").trim();
    if (!label) back("error", "Type a table name, e.g. 5 or Patio 1", to);
    if (label.length > 20) back("error", "Table name is too long (max 20)", to);
    const sectionId = await ownSection(business.id, formData.get("section")); // added into the section you're on

    // new table goes at the end of the list
    const { count } = await supabaseAdmin
        .from("dining_tables")
        .select("id", { count: "exact", head: true })
        .eq("business_id", business.id);

    const { error } = await supabaseAdmin
        .from("dining_tables")
        .insert({ business_id: business.id, label, sort_order: (count ?? 0) + 1, section_id: sectionId });
    if (error) back("error", error.code === "23505" ? `Table ${label} already exists` : error.message, to);
    back("msg", `Added table ${label}`, to);
}

export async function deleteTable(formData: FormData) {
    await requireManager(); // owners/managers only
    const business = await getBusiness();
    if (!business) back("error", "Shop not found");

    const id = String(formData.get("id") ?? "");
    const label = String(formData.get("label") ?? "");
    const to = String(formData.get("back") ?? "") === "floor" ? floorAt(String(formData.get("section") ?? "")) : PAGE;

    // never remove a table while people are eating there
    const { count } = await supabaseAdmin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("business_id", business.id)
        .eq("table_id", id)
        .eq("status", "open");
    if ((count ?? 0) > 0) back("error", `Table ${label} has an open bill. Pay or void it first.`, to);

    const { error } = await supabaseAdmin.from("dining_tables").delete().eq("business_id", business.id).eq("id", id);
    if (error) back("error", error.message, to);
    back("msg", `Removed table ${label}`, to);
}

// ---------------------------------------------------------------------
// SECTIONS (Indoor, Outdoor, Level 2…) — migration 032
// ---------------------------------------------------------------------
export async function addSection(formData: FormData) {
    await requireManager();
    const business = await getBusiness();
    if (!business) back("error", "Shop not found", FLOOR);
    const name = String(formData.get("name") ?? "").trim();
    if (!name) back("error", "Type a section name, e.g. Indoor", FLOOR);
    if (name.length > 30) back("error", "Section name is too long (max 30)", FLOOR);

    const { count } = await supabaseAdmin.from("table_sections").select("id", { count: "exact", head: true }).eq("business_id", business.id);
    const { data, error } = await supabaseAdmin
        .from("table_sections")
        .insert({ business_id: business.id, name, sort_order: (count ?? 0) + 1 })
        .select("id")
        .single();
    if (error) back("error", error.code === "23505" ? `${name} already exists` : error.message, FLOOR);
    back("msg", `Added section ${name}`, floorAt(data?.id ?? ""));
}

export async function renameSection(formData: FormData) {
    await requireManager();
    const business = await getBusiness();
    if (!business) back("error", "Shop not found", FLOOR);
    const id = String(formData.get("id") ?? "");
    const name = String(formData.get("name") ?? "").trim();
    if (!name || name.length > 30) back("error", "Section name must be 1–30 letters", floorAt(id));
    const { error } = await supabaseAdmin.from("table_sections").update({ name }).eq("business_id", business.id).eq("id", id);
    if (error) back("error", error.code === "23505" ? `${name} already exists` : error.message, floorAt(id));
    back("msg", `Renamed to ${name}`, floorAt(id));
}

// remove a section: its tables stay (they move to "no section")
export async function deleteSection(formData: FormData) {
    await requireManager();
    const business = await getBusiness();
    if (!business) back("error", "Shop not found", FLOOR);
    const id = String(formData.get("id") ?? "");
    const name = String(formData.get("name") ?? "");
    const { error } = await supabaseAdmin.from("table_sections").delete().eq("business_id", business.id).eq("id", id);
    if (error) back("error", error.message, floorAt(id));
    back("msg", `Removed section ${name}. Its tables are under Other now.`, FLOOR);
}

// move a section one place left / right in the tabs
export async function moveSection(formData: FormData) {
    await requireManager();
    const business = await getBusiness();
    if (!business) back("error", "Shop not found", FLOOR);
    const id = String(formData.get("id") ?? "");
    const dir = formData.get("dir") === "left" ? -1 : 1;
    const { data: list } = await supabaseAdmin.from("table_sections").select("id").eq("business_id", business.id).order("sort_order").order("created_at");
    const ids = (list ?? []).map((s) => s.id as string);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) back("msg", "That section is already at the end", floorAt(id));
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await Promise.all(ids.map((sid, n) => supabaseAdmin.from("table_sections").update({ sort_order: n + 1 }).eq("id", sid).eq("business_id", business.id)));
    back("msg", "Order saved", floorAt(id));
}

// ---------------------------------------------------------------------
// SAVE THE FLOOR PLAN — the section's floor size + every table's section, spot, shape and size,
// sent by the editor as JSON
// ---------------------------------------------------------------------
export async function saveLayout(formData: FormData) {
    await requireManager();
    const business = await getBusiness();
    if (!business) back("error", "Shop not found", FLOOR);
    let sectionId = String(formData.get("section") ?? "");
    const grid = gridOf(formData.get("cols"), formData.get("rows"));

    let rows: { id: string; section_id: string | null; x: number; y: number; w: number; h: number; shape: string }[];
    try {
        rows = JSON.parse(String(formData.get("layout") ?? "[]"));
        if (!Array.isArray(rows) || rows.length > 300) throw new Error();
    } catch {
        back("error", "Couldn't read the layout. Try again.", floorAt(sectionId));
    }

    // only THIS shop's tables and sections
    const [{ data: tables }, { data: sections }] = await Promise.all([
        supabaseAdmin.from("dining_tables").select("id").eq("business_id", business.id),
        supabaseAdmin.from("table_sections").select("id").eq("business_id", business.id),
    ]);
    const mine = new Set((tables ?? []).map((t) => t.id as string));
    const mySections = new Set((sections ?? []).map((s) => s.id as string));

    // the automatic "Main" / "Other" tab has nowhere to keep a floor size:
    // a different size → it becomes a real section with that name, and its tables move in
    const isLoose = sectionId === NO_SECTION || !mySections.has(sectionId);
    if (isLoose && (grid.cols !== DEFAULT_GRID.cols || grid.rows !== DEFAULT_GRID.rows)) {
        const name = String(formData.get("section_name") ?? "Main").trim().slice(0, 30) || "Main";
        const { data: made, error } = await supabaseAdmin
            .from("table_sections")
            .insert({ business_id: business.id, name, sort_order: mySections.size + 1, cols: grid.cols, rows: grid.rows })
            .select("id")
            .single();
        if (error || !made) back("error", error?.code === "23505" ? `A section called ${name} already exists` : (error?.message ?? "Couldn't save"), FLOOR);
        mySections.add(made.id);
        for (const r of rows) if (!r.section_id) r.section_id = made.id;
        sectionId = made.id;
    } else if (!isLoose) {
        const { error } = await supabaseAdmin
            .from("table_sections")
            .update({ cols: grid.cols, rows: grid.rows })
            .eq("business_id", business.id)
            .eq("id", sectionId);
        if (error) back("error", error.message, floorAt(sectionId));
    }
    const at = floorAt(sectionId);

    const updates = rows
        .filter((r) => r && mine.has(String(r.id)))
        .map((r) => {
            const shape = shapeOf(r.shape);
            const { w, h } = sizeOf(shape, r.w, r.h, grid);
            const { x, y } = clampPos(Number(r.x) || 0, Number(r.y) || 0, w, h, grid);
            const section = r.section_id && mySections.has(String(r.section_id)) ? String(r.section_id) : null;
            return supabaseAdmin
                .from("dining_tables")
                .update({ section_id: section, pos_x: x, pos_y: y, shape, w, h })
                .eq("business_id", business.id)
                .eq("id", String(r.id));
        });
    const results = await Promise.all(updates);
    const failed = results.find((r) => r.error);
    if (failed?.error) back("error", failed.error.message, at);
    back("msg", "Layout saved", at);
}
