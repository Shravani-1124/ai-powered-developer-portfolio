import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Update password",
  robots: { index: false, follow: false },
};

export default function RecoveryFragmentPage() {
  return (
    <Container className="pb-4">
      <PageHeader kicker="Admin" title="Update password" lede="Confirming your recovery link." />
    </Container>
  );
}
