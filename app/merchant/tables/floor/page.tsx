import { ArrowLeft, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { SubmitButton } from "@/components/submit-button";
import { Toast } from "@/components/toast";
import { getBusiness } from "@/lib/business";
import { loadFloor } from "@/lib/floor-data";
import { getStaff } from "@/lib/staff";
import { addSection, deleteSection, moveSection, renameSection } from "../actions";
import { FloorEditor } from "./floor-editor";

// "/merchant/tables/floor" = EDIT LAYOUT (managers): sections + drag tables to where they really sit.
export default function FloorPage({ searchParams }: PageProps<"/merchant/tables/floor">) {
    return (
        <Suspense fallback={<Loading />}>
            <Floor searchParams={searchParams} />
        </Suspense>
    );
}

const INPUT = "h-11 min-w-0 rounded-xl border border-line bg-canvas px-3 font-semibold outline-none focus:border-primary-soft";

async function Floor({ searchParams }: { searchParams: PageProps<"/merchant/tables/floor">["searchParams"] }) {
    await connection();
    const params = await searchParams;
    const business = await getBusiness();
    if (!business) return <p className="p-6 text-danger">Shop not found</p>;
    const staff = await getStaff();
    if (!staff || staff.role === "staff") redirect("/merchant/tables"); // managers / owners only

    const floor = await loadFloor(business.id);
    const current = floor.find((f) => f.id === params.section) ?? floor[0];
    const real = floor.filter((f) => f.real);

    return (
        <>
            {typeof params.msg === "string" && params.msg && <Toast key={String(params.t)} kind="msg" text={params.msg} />}
            {typeof params.error === "string" && <Toast key={String(params.t)} kind="error" text={params.error} />}

            <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-6 py-4">
                <Link href={`/merchant/tables?section=${encodeURIComponent(current.id)}`} className="btn-soft flex h-11 items-center gap-1 px-3 text-sm">
                    <ArrowLeft className="h-4 w-4" /> Tables
                </Link>
                <div className="mr-auto">
                    <h1 className="text-2xl font-bold tracking-tight">Edit layout</h1>
                    <p className="text-sm text-ink-2">Drag each table to where it really sits. Pick a table to change its shape or section.</p>
                </div>
            </div>

            <div className="flex flex-col gap-4 p-4 md:p-6">
                {/* SECTION TABS + manage sections */}
                <div className="card flex flex-col gap-3 p-4">
                    <p className="label-caps text-ink-2">Sections</p>
                    <div className="flex flex-wrap items-center gap-2">
                        {floor.map((f) => (
                            <Link
                                key={f.id}
                                href={`/merchant/tables/floor?section=${encodeURIComponent(f.id)}`}
                                className={`press flex h-10 items-center rounded-lg px-4 text-sm font-semibold ${
                                    f.id === current.id ? "bg-primary-soft text-on-primary" : "bg-tint text-ink-2"
                                }`}
                            >
                                {f.name} <span className="ml-1.5 text-xs opacity-70">{f.tables.length}</span>
                            </Link>
                        ))}
                        <form action={addSection} className="flex gap-2">
                            <input name="name" required maxLength={30} placeholder="New section, e.g. Outdoor" className={`${INPUT} w-52`} />
                            <SubmitButton className="btn-primary h-11 px-4">Add</SubmitButton>
                        </form>
                    </div>

                    {/* the open section: rename / move / remove (not for the automatic Main / Other) */}
                    {current.real && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                            <form action={renameSection} className="flex gap-2">
                                <input type="hidden" name="id" value={current.id} />
                                <input name="name" required maxLength={30} defaultValue={current.name} className={`${INPUT} w-52`} />
                                <SubmitButton className="btn-soft h-11 px-4">Rename</SubmitButton>
                            </form>
                            {real.length > 1 && (
                                <>
                                    <form action={moveSection}>
                                        <input type="hidden" name="id" value={current.id} />
                                        <input type="hidden" name="dir" value="left" />
                                        <SubmitButton aria-label="Move left" className="btn-soft flex h-11 w-11 items-center justify-center">
                                            <ChevronLeft className="h-4 w-4" />
                                        </SubmitButton>
                                    </form>
                                    <form action={moveSection}>
                                        <input type="hidden" name="id" value={current.id} />
                                        <input type="hidden" name="dir" value="right" />
                                        <SubmitButton aria-label="Move right" className="btn-soft flex h-11 w-11 items-center justify-center">
                                            <ChevronRight className="h-4 w-4" />
                                        </SubmitButton>
                                    </form>
                                </>
                            )}
                            <form action={deleteSection} className="ml-auto">
                                <input type="hidden" name="id" value={current.id} />
                                <input type="hidden" name="name" value={current.name} />
                                <SubmitButton className="flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-danger hover:bg-tint">
                                    <Trash2 className="h-4 w-4" /> Remove section
                                </SubmitButton>
                            </form>
                        </div>
                    )}
                </div>

                {/* THE EDITOR: drag + shape + section, then Save layout */}
                <FloorEditor
                    key={current.id + String(params.t ?? "")}
                    section={{ id: current.id, name: current.name }}
                    grid={current.grid}
                    sections={real.map((f) => ({ id: f.id, name: f.name }))}
                    tables={current.tables.map((t) => ({ id: t.id, label: t.label, x: t.x, y: t.y, w: t.w, h: t.h, shape: t.shape, section_id: t.section_id }))}
                />
            </div>
        </>
    );
}
