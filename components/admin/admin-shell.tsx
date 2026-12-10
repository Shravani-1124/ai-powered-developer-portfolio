"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { signOut } from "@/app/admin/actions";
import { cn } from "@/lib/cn";
import { adminNav, isAdminNavCurrent } from "@/lib/admin/sections";

type AdminShellProps = {
  name: string;
  children: ReactNode;
};

export function AdminShell({ name, children }: AdminShellProps) {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;

  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="border-b border-line md:sticky md:top-0 md:h-dvh md:overflow-y-auto md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-4 px-6 py-4 md:px-5">
          <div>
            <p className="font-mono text-xs tracking-[0.08em] text-muted lowercase">Admin</p>
            <Link href="/admin" className="mt-1 block font-display text-lg italic text-ink transition-colors duration-200 hover:text-accent-soft">
              {name}
            </Link>
          </div>
          <button
            type="button"
            className="inline-flex min-h-11 items-center font-sans text-sm underline decoration-accent underline-offset-4 md:hidden"
            aria-expanded={open}
            aria-controls="admin-navigation"
            onClick={() => setOpenPath(open ? null : pathname)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
        <nav
          id="admin-navigation"
          aria-label="Admin"
          className={cn("flex-col gap-1 px-4 pb-4 md:flex md:px-3", open ? "flex" : "hidden")}
        >
          {adminNav.map((item) => {
            const current = isAdminNavCurrent(item.href, pathname, item.exact);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center border-l-2 px-3 font-sans text-[15px] transition-colors duration-200",
                  current ? "border-accent text-accent-soft" : "border-transparent text-muted hover:text-ink",
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <form action={signOut} className="mt-4 border-t border-line px-3 pt-4">
            <button
              type="submit"
              className="inline-flex min-h-11 items-center border-b border-accent pb-px font-sans text-[15px] text-accent-soft transition-colors duration-200 hover:text-ink"
            >
              Sign out
            </button>
          </form>
        </nav>
      </aside>
      <main id="main" tabIndex={-1} className="min-w-0 outline-none">
        <div
          className={cn(
            "mx-auto w-full px-6 py-10 md:px-12 md:py-14",
            pathname === "/admin" ||
            pathname.startsWith("/admin/projects") ||
            pathname.startsWith("/admin/experience") ||
            pathname.startsWith("/admin/education")
              ? "max-w-[1100px]"
              : "max-w-[920px]",
          )}
        >
          {children}
        </div>
      </main>
    </div>
  );
}
