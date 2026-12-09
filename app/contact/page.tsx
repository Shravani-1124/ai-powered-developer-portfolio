import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { DefinitionList } from "@/components/ui/DefinitionList";
import { contactItems } from "@/lib/content/format";
import { getPortfolio } from "@/lib/content/repository";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact Sai Shravani about internships, collaborations and technical work.",
};

export default async function ContactPage() {
  const contact = await getPortfolio().getContact();

  return (
    <Container className="pb-4">
      <PageHeader kicker="Contact" title={contact.title} lede={contact.line} />
      <p className="mt-4 max-w-[38rem] font-sans text-[15px] leading-relaxed text-muted">{contact.note}</p>
      <DefinitionList items={contactItems(contact)} />
    </Container>
  );
}
