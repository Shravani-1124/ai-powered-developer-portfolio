import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { DefinitionList } from "@/components/ui/DefinitionList";
import { contactChannels } from "@/lib/content/placeholders";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact page. Email and profile links are placeholders.",
};

export default function ContactPage() {
  return (
    <Container className="pb-4">
      <PageHeader kicker="Contact" title="Contact" lede={site.contactLine} />
      <DefinitionList items={contactChannels} />
    </Container>
  );
}
