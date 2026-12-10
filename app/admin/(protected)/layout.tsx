import type { Metadata } from "next";
import type { ReactNode } from "react";
import { forbidden, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { getPortfolio } from "@/lib/content/repository";
import { getAdminAccess } from "@/lib/supabase/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  const access = await getAdminAccess();

  if (access === "anonymous") {
    redirect("/admin/login");
  }

  if (access === "unconfigured") {
    return (
      <Container className="pb-4">
        <PageHeader kicker="Admin" title="Admin" lede="Admin sign-in is not configured." />
      </Container>
    );
  }

  if (access === "forbidden") {
    forbidden();
  }

  const profile = await getPortfolio().getProfile();

  return <AdminShell name={profile.name}>{children}</AdminShell>;
}
