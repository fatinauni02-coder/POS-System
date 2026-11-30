// TABLE FLOOR PLAN (migrations 032 + 033) — shared by the Tables screen and the layout editor.
// Each section's floor is a grid of cols × rows cells (changeable in Edit layout).
// A table sits on a cell (pos_x, pos_y) and covers w × h cells (its own size, or its shape's size).

export type Grid = { cols: number; rows: number };
export const DEFAULT_GRID: Grid = { cols: 24, rows: 14 };
export const GRID_LIMITS = { cols: { min: 8, max: 60 }, rows: { min: 6, max: 40 } };
export const SIZE_MAX = 12; // a table is at most 12 × 12 cells

export const SHAPES = {
    square: { label: "Square", w: 3, h: 3 },
    round: { label: "Round", w: 3, h: 3 },
    long: { label: "Long", w: 6, h: 3 },
} as const;
export type Shape = keyof typeof SHAPES;

export function shapeOf(value: unknown): Shape {
    return typeof value === "string" && value in SHAPES ? (value as Shape) : "square";
}

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(lo, Math.round(n)), hi);

// a floor size from the database / a form → always inside the limits
export function gridOf(cols: unknown, rows: unknown): Grid {
    const c = Number(cols);
    const r = Number(rows);
    return {
        cols: Number.isFinite(c) && c > 0 ? clamp(c, GRID_LIMITS.cols.min, GRID_LIMITS.cols.max) : DEFAULT_GRID.cols,
        rows: Number.isFinite(r) && r > 0 ? clamp(r, GRID_LIMITS.rows.min, GRID_LIMITS.rows.max) : DEFAULT_GRID.rows,
    };
}

// a table's size: its own (if set) or its shape's, never bigger than the floor
export function sizeOf(shape: Shape, w: unknown, h: unknown, grid: Grid) {
    const ww = Number(w);
    const hh = Number(h);
    return {
        w: clamp(Number.isFinite(ww) && ww > 0 ? ww : SHAPES[shape].w, 1, Math.min(SIZE_MAX, grid.cols)),
        h: clamp(Number.isFinite(hh) && hh > 0 ? hh : SHAPES[shape].h, 1, Math.min(SIZE_MAX, grid.rows)),
    };
}

// keep a table fully on the floor
export function clampPos(x: number, y: number, w: number, h: number, grid: Grid) {
    return { x: clamp(x, 0, grid.cols - w), y: clamp(y, 0, grid.rows - h) };
}

export type FloorTable = {
    id: string;
    label: string;
    section_id: string | null;
    pos_x: number | null;
    pos_y: number | null;
    shape: string;
    w: number | null;
    h: number | null;
};
export type Placed = Omit<FloorTable, "shape" | "w" | "h"> & { x: number; y: number; w: number; h: number; shape: Shape };

// tables never dragged yet → placed in rows (left to right, top to bottom)
export function place(tables: FloorTable[], grid: Grid): Placed[] {
    let cx = 0;
    let cy = 0;
    let rowH = 0;
    return tables.map((t) => {
        const shape = shapeOf(t.shape);
        const { w, h } = sizeOf(shape, t.w, t.h, grid);
        if (t.pos_x != null && t.pos_y != null) return { ...t, shape, w, h, ...clampPos(t.pos_x, t.pos_y, w, h, grid) };
        if (cx + w > grid.cols) {
            cx = 0;
            cy += rowH + 1;
            rowH = 0;
        }
        const spot = clampPos(cx, cy, w, h, grid);
        cx += w + 1;
        rowH = Math.max(rowH, h);
        return { ...t, shape, w, h, ...spot };
    });
}

// CSS for a table on the floor: % of the floor, so it scales with the screen
export function tileStyle(t: { x: number; y: number; w: number; h: number }, grid: Grid) {
    return {
        left: `${(t.x / grid.cols) * 100}%`,
        top: `${(t.y / grid.rows) * 100}%`,
        width: `${(t.w / grid.cols) * 100}%`,
        height: `${(t.h / grid.rows) * 100}%`,
    };
}

// CSS for the floor itself: right shape + a dot on every cell
export function floorStyle(grid: Grid) {
    return {
        aspectRatio: `${grid.cols} / ${grid.rows}`,
        backgroundImage: "radial-gradient(var(--color-line) 1px, transparent 1px)",
        backgroundSize: `calc(100% / ${grid.cols}) calc(100% / ${grid.rows})`,
    };
}

// "none" = tables that aren't in any section
export const NO_SECTION = "none";
