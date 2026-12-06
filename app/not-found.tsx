import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This address is not part of the site.",
};

export default function NotFound() {
  return (
    <Container className="pb-4">
      <PageHeader kicker="404" title="Page not found" lede="This address is not part of the site." />
      <Link
        href="/"
        className="mt-8 inline-flex min-h-11 items-center border-b border-accent pb-px font-sans text-lg text-accent-soft transition-colors duration-200 hover:text-ink"
      >
        Back to home
      </Link>
    </Container>
  );
}
