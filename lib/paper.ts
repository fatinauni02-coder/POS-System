import type { CSSProperties } from "react";

// RECEIPT PAPER WIDTH (Settings → Receipt & printing), typed in mm. Only the WIDTH: the length follows the order.
export const DEFAULT_PAPER_MM = 80; // not set → 80mm
export const MIN_PAPER_MM = 40;
export const MAX_PAPER_MM = 120;

// what was typed → a width in mm (empty / not a number / too small or big → the default)
export function paperMm(value: unknown): number {
    const mm = Math.round(Number(value));
    return value === null || value === "" || !Number.isFinite(mm) || mm < MIN_PAPER_MM || mm > MAX_PAPER_MM ? DEFAULT_PAPER_MM : mm;
}

// CSS variables the receipt, tickets and Settings preview read:
//   --paper-w = what the printer can actually print (an 80mm roll prints ~72mm, a 58mm roll ~48mm)
//   --rs      = text size (1 = the 80mm size; smaller paper → smaller text, so a line still fits)
export function paperVars(value: unknown): CSSProperties {
    const mm = paperMm(value);
    const printable = mm - (mm < 70 ? 10 : 8);
    const scale = Math.min(1.2, Math.max(0.8, printable / 72));
    return { "--paper-w": `${printable}mm`, "--rs": scale.toFixed(3) } as CSSProperties;
}
