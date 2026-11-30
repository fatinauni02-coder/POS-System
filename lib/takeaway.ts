// TAKEAWAY CALLING NUMBER — T01, T02… per outlet, starts again at T01 every day (Malaysia time).
// Given by the database (migration 030) to every takeaway order, at the till or from the counter QR.

// 5 → "T05" (no number = null)
export function takeawayCode(n: number | null | undefined): string | null {
    return n == null ? null : `T${String(n).padStart(2, "0")}`;
}

// what a QR order shows big: takeaway "T05", dine-in (or an old order) "Q12"
export function qrCode(q: { ticket_no: number; order_type: string; takeaway_no?: number | null }): string {
    return (q.order_type === "takeaway" && takeawayCode(q.takeaway_no)) || `Q${q.ticket_no}`;
}
