"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SkipLink } from "@/components/layout/SkipLink";
import { isAdminDashboardPath } from "@/lib/admin/sections";

type SiteFrameProps = {
  name: string;
  location: string;
  children: ReactNode;
};

export function SiteFrame({ name, location, children }: SiteFrameProps) {
  const pathname = usePathname();

  if (isAdminDashboardPath(pathname)) {
    return <div className="flex min-h-dvh flex-1 flex-col">{children}</div>;
  }

  return (
    <>
      <SkipLink />
      <SiteHeader name={name} />
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 scroll-mt-20 overflow-x-hidden outline-none">
        {children}
      </main>
      <SiteFooter name={name} location={location} />
    </>
  );
}
