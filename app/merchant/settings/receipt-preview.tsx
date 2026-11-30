"use client";

import { useState } from "react";
import { paperMm, paperVars } from "@/lib/paper";

// Settings → Receipt & printing: the settings card on the left, a LIVE preview card on the right.
// It listens to the paper-width and footer boxes inside the settings card (onInput bubbles up),
// so the preview changes while you type — before you press Save.
export function ReceiptPreviewTab({
    paper,
    footer,
    shopName,
    address,
    children,
}: {
    paper: number | null;
    footer: string | null;
    shopName: string;
    address: string | null;
    children: React.ReactNode; // the settings card
}) {
    const [mm, setMm] = useState<string>(paper == null ? "" : String(paper));
    const [foot, setFoot] = useState(footer ?? "");
    const size = (px: number) => ({ fontSize: `calc(${px}px * var(--rs, 1))` }); // same sizes as the real receipt

    return (
        <div
            className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-5"
            onInput={(e) => {
                const box = e.target as HTMLInputElement;
                if (box.name === "receipt_paper_mm") setMm(box.value);
                if (box.name === "receipt_footer") setFoot(box.value);
            }}
        >
            {children}

            {/* PREVIEW CARD — real width on screen (mm), same text sizes as the printed receipt */}
            <aside className="card flex flex-col items-center p-4 md:p-6 lg:sticky lg:top-6">
                <p className="label-caps mb-3 self-start text-ink-2">Preview · {paperMm(mm)}mm paper</p>
                <div className="rounded-xl bg-tint p-4" style={paperVars(mm)}>
                    <div className="w-[var(--paper-w,72mm)] bg-white p-1 font-mono leading-snug text-black shadow-card" style={size(12)}>
                        <div className="text-center">
                            <p className="font-sans font-bold" style={size(16)}>
                                {shopName}
                            </p>
                            {address && <p>{address}</p>}
                        </div>
                        <div className="mt-2 border-2 border-black py-1 text-center">
                            <p style={size(11)}>YOUR NUMBER</p>
                            <p className="font-sans font-bold" style={size(36)}>
                                T05
                            </p>
                        </div>
                        <Dashes />
                        <Row left="Order #1023" right="Cash" bold />
                        <p>30/11/2026 9:47 am</p>
                        <p>Takeaway · T05</p>
                        <Dashes />
                        <Row left="2 x Iced Latte" right="RM 18.00" />
                        <div className="pl-4">
                            <Row left="+ Oat milk" right="RM 3.00" />
                        </div>
                        <Row left="1 x Croissant" right="RM 7.50" />
                        <Dashes />
                        <Row left="TOTAL" right="RM 28.50" bold />
                        <Row left="Cash" right="RM 50.00" />
                        <Row left="Change" right="RM 21.50" />
                        <Dashes />
                        <div className="text-center">
                            {foot.trim() && <p>{foot}</p>}
                            <p>Thank you!</p>
                        </div>
                    </div>
                </div>
                <p className="mt-3 max-w-64 text-center text-xs text-ink-3">Sample order. The length follows each real order.</p>
            </aside>
        </div>
    );
}

function Row({ left, right, bold = false }: { left: string; right: string; bold?: boolean }) {
    return (
        <div className={`flex justify-between gap-2 ${bold ? "font-bold" : ""}`}>
            <span className="min-w-0 break-words">{left}</span>
            <span className="shrink-0">{right}</span>
        </div>
    );
}

function Dashes() {
    return <div className="my-1 border-t border-dashed border-black" />;
}
