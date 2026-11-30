"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { inArea, isActive, NavBadge, visibleNav, type NavProps } from "@/components/side-nav";

export function BottomNav({ isManager, isRestaurant, newQr, lowStock, isHq = false, features }: NavProps) {
  const pathname = usePathname();

  return (
    <nav className="flex shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
      {visibleNav(isManager, isRestaurant, pathname, isHq, features).map((n) => {
        const { href, label, icon: Icon } = n;
        const active = isActive(n, pathname);
        return (
          <Link
            key={href}
            href={inArea(href, pathname)}
            className={`relative flex min-w-0 flex-1 flex-col items-center gap-1 py-2 text-[10px] sm:text-xs ${
              active ? "text-primary font-semibold" : "text-ink-2"
            }`}
          >
            <Icon size={20} />
            <span className="w-full truncate text-center">{label}</span>
            <NavBadge href={href} newQr={newQr} lowStock={lowStock} />
          </Link>
        );
      })}
    </nav>
  );
}