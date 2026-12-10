import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { getAdminAccess } from "@/lib/supabase/session";
import { LoginForm } from "./login-form";
import { RecoveryRequestForm } from "./recovery-request-form";

export const instant = false;

export const metadata: Metadata = {
  title: "Admin sign-in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const access = await getAdminAccess();
  const params = await searchParams;

  if (access === "admin") {
    redirect("/admin");
  }

  return (
    <Container className="pb-4">
      <PageHeader
        kicker="Admin"
        title="Sign in"
        lede={
          access === "unconfigured"
            ? "Admin sign-in is not configured."
            : "Admin accounts are created privately. There is no public registration."
        }
      />
      {params.reset === "success" ? (
        <p className="mt-8 max-w-[24rem] font-sans text-[15px] text-ink">Password updated. Sign in with the new password.</p>
      ) : null}
      {access === "unconfigured" ? null : (
        <>
          <LoginForm />
          <RecoveryRequestForm />
        </>
      )}
    </Container>
  );
}
