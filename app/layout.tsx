import type { Metadata, Viewport } from "next";
import { Fraunces, IBM_Plex_Mono, Source_Sans_3 } from "next/font/google";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SkipLink } from "@/components/layout/SkipLink";
import { MotionProviders } from "@/components/motion/MotionProviders";
import { getPortfolio } from "@/lib/content/repository";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  display: "swap",
  style: ["normal", "italic"],
  variable: "--font-fraunces",
});

const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  display: "swap",
  style: ["normal", "italic"],
  variable: "--font-source",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-plex-mono",
});

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getPortfolio().getProfile();

  return {
    title: {
      default: profile.name,
      template: `%s · ${profile.name}`,
    },
    description: profile.headline,
  };
}

export const viewport: Viewport = {
  themeColor: "#111014",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const profile = await getPortfolio().getProfile();

  return (
    <html lang="en" className={`${fraunces.variable} ${sourceSans.variable} ${plexMono.variable}`}>
      <body className="flex min-h-dvh flex-col bg-paper font-sans text-ink antialiased">
        <MotionProviders>
          <SkipLink />
          <SiteHeader name={profile.name} />
          <main id="main" tabIndex={-1} className="flex-1 scroll-mt-20 outline-none">
            {children}
          </main>
          <SiteFooter name={profile.name} location={profile.institution} />
        </MotionProviders>
      </body>
    </html>
  );
}
