import { Clock, LayoutGrid, PencilRuler, QrCode, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Loading } from "@/components/loading";
import { Toast } from "@/components/toast";
import { getBusiness } from "@/lib/business";
import { formatRM, toSen } from "@/lib/money";
import { getStaff } from "@/lib/staff";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { floorStyle, tileStyle } from "@/lib/floor";
import { loadFloor } from "@/lib/floor-data";

// "/merchant/tables" = restaurant mode: the FLOOR PLAN of each section (Indoor, Outdoor…),
// every table where it really sits, free or with an open bill. Managers: "Edit layout".
export default function TablesPage({ searchParams }: PageProps<"/merchant/tables">) {
    return (
        <Suspense fallback={<Loading />}>
            <Tables searchParams={searchParams} />
        </Suspense>
    );
}

type BillRow = {
    id: number;
    order_no: number;
    table_id: string;
    subtotal: number | string;
    created_at: string;
    order_items: { quantity: number; round: number; voided: boolean }[];
};

async function Tables({ searchParams }: { searchParams: PageProps<"/merchant/tables">["searchParams"] }) {
    const params = await searchParams;
    await connection(); // "minutes seated" uses the time right now

    const business = await getBusiness();
    if (!business) return <p className="p-6 text-danger">Shop not found</p>;
    const staff = await getStaff();
    const isManager = staff !== null && staff.role !== "staff";

    // sections + tables (placed on the floor) + open bills (with their lines) + QR orders waiting, all at once
    const [floor, { data: bills }, { data: waiting }] = await Promise.all([
        loadFloor(business.id),
        supabaseAdmin
            .from("orders")
            .select("id, order_no, table_id, subtotal, created_at, order_items(quantity, round, voided)")
            .eq("business_id", business.id)
            .eq("status", "open")
            .not("table_id", "is", null),
        supabaseAdmin.from("qr_orders").select("table_id").eq("business_id", business.id).eq("status", "new"),
    ]);

    // table id → its open bill / how many QR orders wait (Map = quick lookup)
    const billFor = new Map(((bills ?? []) as BillRow[]).map((b) => [b.table_id, b]));
    const qrFor = new Map<string, number>();
    for (const q of waiting ?? []) if (q.table_id) qrFor.set(q.table_id, (qrFor.get(q.table_id) ?? 0) + 1);

    const list = floor.flatMap((f) => f.tables);
    // which section tab is open (?section=…), else the first
    const current = floor.find((f) => f.id === params.section) ?? floor[0];
    const openTotal = [...billFor.values()].reduce((sum, b) => sum + toSen(b.subtotal), 0);

    return (
        <>
            {typeof params.msg === "string" && <Toast key={String(params.t)} kind="msg" text={params.msg} />}
            {typeof params.error === "string" && <Toast key={String(params.t)} kind="error" text={params.error} />}

            {/* HEADER BAR (white, full width) */}
            <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-6 py-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-tint text-primary">
                    <LayoutGrid className="h-6 w-6" />
                </span>
                <div className="mr-auto">
                    <h1 className="text-2xl font-bold tracking-tight">Tables</h1>
                    <p className="money text-sm text-ink-2">
                        {billFor.size} of {list.length} occupied · {formatRM(openTotal)} open on tables
                    </p>
                </div>
                {/* legend */}
                <div className="hidden items-center gap-4 text-sm text-ink-2 md:flex">
                    <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-full border-2 border-line bg-surface" />
                        Free
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-full bg-primary" />
                        Occupied
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-full bg-danger" />
                        QR order waiting
                    </span>
                </div>
                {isManager && (
                    <>
                        <Link href="/merchant/tables/qr" className="btn-soft flex h-12 items-center gap-2 px-4">
                            <QrCode className="h-5 w-5" />
                            <span className="hidden sm:inline">QR codes</span>
                        </Link>
                        <Link
                            href={`/merchant/tables/floor${current ? `?section=${encodeURIComponent(current.id)}` : ""}`}
                            className="btn-soft flex h-12 items-center gap-2 px-4"
                        >
                            <PencilRuler className="h-5 w-5" />
                            <span className="hidden sm:inline">Edit layout</span>
                        </Link>
                    </>
                )}
                <Link href="/merchant" className="btn-primary flex h-12 items-center gap-2 px-5">
                    <ShoppingBag className="h-5 w-5" />
                    Takeaway order
                </Link>
            </div>

            <div className="flex flex-col gap-4 p-4 md:p-6">
                {/* SECTION TABS (only when there's more than one) */}
                {floor.length > 1 && (
                    <div className="flex gap-1 overflow-x-auto rounded-xl bg-tint p-1">
                        {floor.map((f) => {
                            const busy = f.tables.filter((t) => billFor.has(t.id)).length;
                            return (
                                <Link
                                    key={f.id}
                                    href={`/merchant/tables?section=${encodeURIComponent(f.id)}`}
                                    className={`press flex h-11 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-semibold ${
                                        f.id === current?.id ? "bg-surface text-primary shadow-card" : "text-ink-2"
                                    }`}
                                >
                                    {f.name}
                                    <span className="money text-xs text-ink-3">
                                        {busy}/{f.tables.length}
                                    </span>
                                </Link>
                            );
                        })}
                    </div>
                )}

                {list.length === 0 && (
                    <p className="card p-10 text-center text-ink-2">No tables yet{isManager ? " — tap Edit layout to add them" : ""}</p>
                )}

                {/* THE FLOOR: each table where it really sits (positions are % so it fits any screen) */}
                {current && current.tables.length > 0 && (
                    <div className="card overflow-x-auto p-3">
                        <div
                            className="relative min-w-[560px] rounded-xl bg-canvas"
                            style={floorStyle(current.grid)}
                        >
                            {current.tables.map((t) => {
                                const bill = billFor.get(t.id);
                                const qr = qrFor.get(t.id) ?? 0;
                                const href = `/merchant?table=${encodeURIComponent(t.label)}`;
                                const items = bill ? bill.order_items.filter((l) => !l.voided).reduce((n, l) => n + l.quantity, 0) : 0;
                                const mins = bill ? minutesSince(bill.created_at) : 0;
                                const look = bill
                                    ? "border-primary bg-tint text-primary"
                                    : "border-dashed border-line bg-surface hover:border-primary-soft";
                                return (
                                    <Link
                                        key={t.id}
                                        href={href}
                                        style={tileStyle(t, current.grid)}
                                        className={`press absolute flex flex-col items-center justify-center gap-0.5 overflow-hidden border-2 p-1 text-center shadow-card ${look} ${
                                            t.shape === "round" ? "rounded-full" : "rounded-xl"
                                        }`}
                                    >
                                        {/* QR order waiting: red dot with the count */}
                                        {qr > 0 && (
                                            <span className="absolute top-1 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
                                                {qr}
                                            </span>
                                        )}
                                        <span className="truncate text-lg leading-tight font-bold">{t.label}</span>
                                        {bill ? (
                                            <>
                                                <span className="money text-xs font-bold text-ink">{formatRM(toSen(bill.subtotal))}</span>
                                                <span className={`money flex items-center gap-0.5 text-[11px] ${mins >= 60 ? "text-danger" : "text-ink-2"}`}>
                                                    <Clock className="h-3 w-3" />
                                                    {mins}m · {items}
                                                </span>
                                            </>
                                        ) : (
                                            <span className="text-[11px] font-semibold text-ink-3">Free</span>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                )}
                {current && current.tables.length === 0 && list.length > 0 && (
                    <p className="card p-10 text-center text-ink-2">No tables in {current.name} yet</p>
                )}
            </div>
        </>
    );
}

// how long ago, in whole minutes (a helper, so the page itself stays "pure" for React's lint rule)
function minutesSince(iso: string) {
    return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
}
