"use client";

import { Minus, Plus, Save, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { clampPos, floorStyle, GRID_LIMITS, NO_SECTION, SHAPES, SIZE_MAX, sizeOf, tileStyle, type Grid, type Shape } from "@/lib/floor";
import { addTable, deleteTable, saveLayout } from "../actions";

type T = { id: string; label: string; x: number; y: number; w: number; h: number; shape: Shape; section_id: string | null };

const INPUT = "h-11 min-w-0 rounded-xl border border-line bg-canvas px-3 font-semibold outline-none focus:border-primary-soft";

// THE FLOOR-PLAN EDITOR for one section:
//   • floor size (columns × rows) — a bigger floor = tables look smaller
//   • drag a table to move it, drag its corner (or use + / −) to resize it
//   • shape, section, remove; add a table
// Nothing is saved until "Save layout" (sends everything as JSON to saveLayout).
export function FloorEditor({
    section,
    grid: startGrid,
    sections,
    tables,
}: {
    section: { id: string; name: string };
    grid: Grid;
    sections: { id: string; name: string }[];
    tables: T[];
}) {
    const [grid, setGrid] = useState<Grid>(startGrid);
    const [list, setList] = useState<T[]>(tables);
    const [picked, setPicked] = useState<string | null>(null);
    const [dirty, setDirty] = useState(false);
    const floor = useRef<HTMLDivElement>(null);
    // what's being dragged: "move" (where on the table you grabbed it) or "size" (the corner)
    const drag = useRef<{ id: string; mode: "move" | "size"; dx: number; dy: number } | null>(null);

    const sel = list.find((t) => t.id === picked) ?? null;
    const change = (id: string, patch: Partial<T>) => {
        setList((l) => l.map((t) => (t.id === id ? { ...t, ...patch } : t)));
        setDirty(true);
    };

    // pointer position → grid cell (decimal)
    function cellAt(e: React.PointerEvent) {
        const r = floor.current!.getBoundingClientRect();
        return { cx: ((e.clientX - r.left) / r.width) * grid.cols, cy: ((e.clientY - r.top) / r.height) * grid.rows };
    }

    // resize a table, keeping it on the floor
    function resize(t: T, w: number, h: number) {
        const size = sizeOf(t.shape, w, h, grid);
        change(t.id, { ...size, ...clampPos(t.x, t.y, size.w, size.h, grid) });
    }

    // change the floor size: every table is pulled back inside if it would fall off
    function setFloor(next: Grid) {
        const g = {
            cols: Math.min(Math.max(next.cols, GRID_LIMITS.cols.min), GRID_LIMITS.cols.max),
            rows: Math.min(Math.max(next.rows, GRID_LIMITS.rows.min), GRID_LIMITS.rows.max),
        };
        setGrid(g);
        setList((l) =>
            l.map((t) => {
                const size = sizeOf(t.shape, t.w, t.h, g);
                return { ...t, ...size, ...clampPos(t.x, t.y, size.w, size.h, g) };
            }),
        );
        setDirty(true);
    }

    return (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
            {/* FLOOR */}
            <div className="card overflow-x-auto p-3">
                <div
                    ref={floor}
                    className="relative min-w-[560px] touch-none rounded-xl bg-canvas select-none"
                    style={floorStyle(grid)}
                    onPointerDown={(e) => {
                        if (e.target === e.currentTarget) setPicked(null); // tap the empty floor = unselect
                    }}
                >
                    {list.map((t) => (
                        <div
                            key={t.id}
                            style={tileStyle(t, grid)}
                            onPointerDown={(e) => {
                                e.currentTarget.setPointerCapture(e.pointerId);
                                const { cx, cy } = cellAt(e);
                                const corner = (e.target as HTMLElement).dataset.corner === "1";
                                drag.current = { id: t.id, mode: corner ? "size" : "move", dx: cx - t.x, dy: cy - t.y };
                                setPicked(t.id);
                            }}
                            onPointerMove={(e) => {
                                const d = drag.current;
                                if (d?.id !== t.id) return;
                                const { cx, cy } = cellAt(e);
                                if (d.mode === "move") {
                                    const spot = clampPos(cx - d.dx, cy - d.dy, t.w, t.h, grid);
                                    if (spot.x !== t.x || spot.y !== t.y) change(t.id, spot);
                                } else {
                                    const w = Math.min(Math.round(cx - t.x), grid.cols - t.x);
                                    const h = Math.min(Math.round(cy - t.y), grid.rows - t.y);
                                    if (w !== t.w || h !== t.h) resize(t, Math.max(1, w), Math.max(1, h));
                                }
                            }}
                            onPointerUp={() => (drag.current = null)}
                            className={`absolute flex cursor-grab items-center justify-center border-2 bg-surface text-center font-bold shadow-card active:cursor-grabbing ${
                                t.shape === "round" ? "rounded-full" : "rounded-xl"
                            } ${picked === t.id ? "z-10 border-primary text-primary ring-4 ring-primary-soft/40" : "border-line"}`}
                        >
                            <span className="pointer-events-none truncate px-1 text-[clamp(10px,1.4vw,18px)]">{t.label}</span>
                            {/* resize corner (only on the picked table) */}
                            {picked === t.id && (
                                <span
                                    data-corner="1"
                                    className="absolute -right-2 -bottom-2 h-5 w-5 cursor-nwse-resize rounded-md border-2 border-primary bg-surface"
                                    aria-label="Drag to resize"
                                />
                            )}
                        </div>
                    ))}
                    {list.length === 0 && (
                        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-ink-3">No tables in {section.name} yet. Add one →</p>
                    )}
                </div>
            </div>

            {/* SIDE PANEL */}
            <div className="flex flex-col gap-4">
                {/* save */}
                <form action={saveLayout} className="card flex flex-col gap-2 p-4">
                    <input type="hidden" name="section" value={section.id} />
                    <input type="hidden" name="section_name" value={section.name} />
                    <input type="hidden" name="cols" value={grid.cols} />
                    <input type="hidden" name="rows" value={grid.rows} />
                    <input
                        type="hidden"
                        name="layout"
                        value={JSON.stringify(list.map(({ id, x, y, w, h, shape, section_id }) => ({ id, x, y, w, h, shape, section_id })))}
                    />
                    <SubmitButton className="btn-primary flex h-12 items-center justify-center gap-2" disabled={!dirty}>
                        <Save className="h-5 w-5" /> Save layout
                    </SubmitButton>
                    <p className="text-center text-xs text-ink-3">{dirty ? "You have changes that aren't saved yet." : "Drag a table to move it."}</p>
                </form>

                {/* floor size */}
                <div className="card flex flex-col gap-3 p-4">
                    <p className="label-caps text-ink-2">Floor size · {section.name}</p>
                    <Stepper label="Width" value={grid.cols} min={GRID_LIMITS.cols.min} max={GRID_LIMITS.cols.max} onChange={(v) => setFloor({ ...grid, cols: v })} />
                    <Stepper label="Length" value={grid.rows} min={GRID_LIMITS.rows.min} max={GRID_LIMITS.rows.max} onChange={(v) => setFloor({ ...grid, rows: v })} />
                    <p className="text-xs text-ink-3">In squares (the dots). A bigger floor fits more tables, and each table looks smaller.</p>
                </div>

                {/* the picked table */}
                {sel ? (
                    <div className="card flex flex-col gap-3 p-4">
                        <p className="label-caps text-ink-2">Table {sel.label}</p>
                        <div>
                            <p className="mb-1 text-sm font-semibold text-ink-2">Shape</p>
                            <div className="grid grid-cols-3 gap-1 rounded-xl bg-tint p-1">
                                {(Object.keys(SHAPES) as Shape[]).map((s) => (
                                    <button
                                        key={s}
                                        type="button"
                                        onClick={() => {
                                            const size = sizeOf(s, SHAPES[s].w, SHAPES[s].h, grid);
                                            change(sel.id, { shape: s, ...size, ...clampPos(sel.x, sel.y, size.w, size.h, grid) });
                                        }}
                                        className={`h-10 rounded-lg text-sm font-semibold ${sel.shape === s ? "bg-surface text-primary shadow-card" : "text-ink-2"}`}
                                    >
                                        {SHAPES[s].label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <Stepper label="Table width" value={sel.w} min={1} max={Math.min(SIZE_MAX, grid.cols)} onChange={(v) => resize(sel, v, sel.h)} />
                        <Stepper label="Table length" value={sel.h} min={1} max={Math.min(SIZE_MAX, grid.rows)} onChange={(v) => resize(sel, sel.w, v)} />
                        <p className="-mt-1 text-xs text-ink-3">Or drag the small square at the table&apos;s corner.</p>
                        {sections.length > 0 && (
                            <label className="block">
                                <span className="text-sm font-semibold text-ink-2">Section</span>
                                <select
                                    value={sel.section_id ?? NO_SECTION}
                                    onChange={(e) => change(sel.id, { section_id: e.target.value === NO_SECTION ? null : e.target.value })}
                                    className={`${INPUT} mt-1 w-full`}
                                >
                                    {sections.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name}
                                        </option>
                                    ))}
                                    <option value={NO_SECTION}>Other (no section)</option>
                                </select>
                                {(sel.section_id ?? NO_SECTION) !== section.id && (
                                    <span className="mt-1 block text-xs text-primary">Moves to that section when you save.</span>
                                )}
                            </label>
                        )}
                        <form action={deleteTable}>
                            <input type="hidden" name="id" value={sel.id} />
                            <input type="hidden" name="label" value={sel.label} />
                            <input type="hidden" name="back" value="floor" />
                            <input type="hidden" name="section" value={section.id} />
                            <SubmitButton className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-danger hover:bg-tint">
                                <Trash2 className="h-4 w-4" /> Remove table
                            </SubmitButton>
                        </form>
                    </div>
                ) : (
                    <p className="card p-4 text-sm text-ink-2">Tap a table to change its shape, size or section.</p>
                )}

                {/* add a table into this section */}
                <form action={addTable} className="card flex flex-col gap-2 p-4">
                    <p className="label-caps text-ink-2">Add table to {section.name}</p>
                    <input type="hidden" name="back" value="floor" />
                    <input type="hidden" name="section" value={section.id} />
                    <div className="flex gap-2">
                        <input name="label" required maxLength={20} placeholder="e.g. 5 or Patio 1" className={`${INPUT} flex-1`} />
                        <SubmitButton className="btn-primary h-11 px-4">Add</SubmitButton>
                    </div>
                    {dirty && <p className="text-xs text-danger">Save layout first, or your changes are lost.</p>}
                </form>
            </div>
        </div>
    );
}

// − [ 24 ] +   (type a number or tap the buttons)
function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
    const btn = "flex h-10 w-10 items-center justify-center rounded-lg bg-tint text-ink-2 disabled:opacity-40";
    return (
        <div className="flex items-center gap-2">
            <span className="flex-1 text-sm font-semibold text-ink-2">{label}</span>
            <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`${label} smaller`}>
                <Minus className="h-4 w-4" />
            </button>
            <input
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                value={value}
                onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= min && v <= max) onChange(v);
                }}
                className="h-10 w-14 rounded-lg border border-line bg-canvas text-center font-semibold outline-none"
            />
            <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`${label} bigger`}>
                <Plus className="h-4 w-4" />
            </button>
        </div>
    );
}
