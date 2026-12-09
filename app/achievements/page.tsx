import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { getPortfolio } from "@/lib/content/repository";

export const metadata: Metadata = {
  title: "Achievements",
  description: "Filmmaking, theatre and cultural work at IIT Bombay.",
};

export default async function AchievementsPage() {
  const achievements = await getPortfolio().getAchievements();

  return (
    <Container className="pb-4">
      <PageHeader kicker="Achievements" title="Achievements" />
      <ul className="mt-10 max-w-[40rem] list-none p-0">
        {achievements.map((item) => (
          <li key={item.id} className="border-t border-line py-4 font-sans text-lg leading-relaxed last:border-b">
            {item.description}
          </li>
        ))}
      </ul>
    </Container>
  );
}
