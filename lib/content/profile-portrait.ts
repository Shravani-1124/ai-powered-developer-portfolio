/** The current About photograph. A portrait saved from the admin editor replaces it. */
export const PROFILE_PORTRAIT_SRC = "/images/profile.jpg";

export function displayedPortrait(
  portrait: { src?: string; alt?: string } | null | undefined,
  name: string,
): { src: string; alt: string } {
  const src = portrait?.src?.trim();
  const alt = portrait?.alt?.trim();

  return {
    src: src || PROFILE_PORTRAIT_SRC,
    alt: alt || name,
  };
}
