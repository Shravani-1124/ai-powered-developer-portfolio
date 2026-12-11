/** The assistant lives on the homepage only. Admin, sign-in, and other routes stay without it. */
export function showsPortfolioChat(pathname: string): boolean {
  return pathname === "/";
}
