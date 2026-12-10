import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { adminAuthConfigured } from "@/lib/admin/access";
import { createSessionClient } from "@/lib/supabase/session";
import { UpdatePasswordForm } from "./update-password-form";

export const instant = false;

export const metadata: Metadata = {
  title: "Update password",
  robots: { index: false, follow: false },
};

async function recoverySessionReady(): Promise<boolean> {
  const env = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
  };

  if (!adminAuthConfigured(env)) {
    return false;
  }

  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.getUser();

  return !error && Boolean(data.user);
}

export default async function UpdatePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const linkFailed = params.error === "link";
  const ready = linkFailed ? false : await recoverySessionReady();

  return (
    <Container className="pb-4">
      <PageHeader
        kicker="Admin"
        title="Update password"
        lede={
          ready
            ? "Choose a new password. You will sign in with it afterwards."
            : "This recovery link is invalid or has expired. Request a new link from the sign-in page."
        }
      />
      {ready ? <UpdatePasswordForm /> : null}
      {ready ? null : (
        <Link
          href="/admin/login"
          className="mt-8 inline-flex min-h-11 items-center border-b border-accent pb-px font-sans text-lg text-accent-soft transition-colors duration-200 hover:text-ink"
        >
          Back to sign in
        </Link>
      )}
    </Container>
  );
}
