"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { PortfolioChat } from "@/components/assistant/portfolio-chat";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SkipLink } from "@/components/layout/SkipLink";
import { showsPortfolioChat } from "@/lib/assistant/visibility";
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
      <main id="main" tabIndex={-1} className="flex-1 scroll-mt-20 outline-none">
        {children}
      </main>
      <SiteFooter name={name} location={location} />
      {showsPortfolioChat(pathname) ? <PortfolioChat /> : null}
    </>
  );
}
