"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Container } from "@/components/layout/Container";
import { cn } from "@/lib/cn";
import { isCurrentPath, primaryNav } from "@/lib/navigation";

type SiteHeaderProps = {
  name: string;
};

export function SiteHeader({ name }: SiteHeaderProps) {
  const pathname = usePathname();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const open = menuPath === pathname;
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuPath(null);
        menuButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper">
      <Container className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1 py-3 md:py-4">
        <Link href="/" className="font-display text-[15px] italic transition-colors duration-200 hover:text-accent-soft">
          {name}
        </Link>
        <button
          ref={menuButtonRef}
          type="button"
          className="inline-flex min-h-11 items-center font-sans text-sm underline decoration-accent underline-offset-4 md:hidden"
          aria-expanded={open}
          aria-controls="site-navigation"
          onClick={() => setMenuPath(open ? null : pathname)}
        >
          {open ? "Close" : "Menu"}
        </button>
        <nav
          id="site-navigation"
          aria-label="Primary"
          className={cn(
            "basis-full flex-col gap-1 md:basis-auto md:flex-row md:items-center md:gap-x-6",
            open ? "flex" : "hidden md:flex",
          )}
        >
          {primaryNav.map((item) => {
            const current = isCurrentPath(item.href, pathname);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center font-sans text-sm transition-colors duration-200 hover:text-accent-soft md:min-h-0",
                  current
                    ? "text-accent-soft underline decoration-accent decoration-1 underline-offset-4"
                    : "text-ink",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </Container>
    </header>
  );
}
