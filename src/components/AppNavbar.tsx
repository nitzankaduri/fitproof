"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Code2, Ruler, ShoppingBag, Sparkles } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Demo Storefront", icon: ShoppingBag },
  { href: "/import", label: "AI & Loox Importer", icon: Sparkles },
  { href: "/embed", label: "Embed Widget", icon: Code2 },
  { href: "/dashboard", label: "Merchant ROI", icon: BarChart3 },
] as const;

export function AppNavbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-900 text-white shadow-sm">
            <Ruler className="h-4.5 w-4.5" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-stone-900">
                FitProof
              </span>
              <span className="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200 sm:inline-block">
                Anti-Return Engine
              </span>
            </div>
            <p className="text-[11px] text-stone-500">
              Body-Match Sizing Social Proof
            </p>
          </div>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-1 rounded-xl bg-stone-100 p-1"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all sm:text-sm ${
                  active
                    ? "bg-white text-stone-900 shadow-sm"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs text-stone-600 lg:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <span className="font-medium text-stone-800">ATELIER NOIR</span>
          <span className="text-stone-400">·</span>
          <span>Live Local Store</span>
        </div>
      </div>
    </header>
  );
}
