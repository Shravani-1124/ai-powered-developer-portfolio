/** Public portfolio pages only. Admin, sign-in, and password recovery stay without the chat. */
export function showsPortfolioChat(pathname: string): boolean {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return false;
  }

  if (pathname === "/auth" || pathname.startsWith("/auth/")) {
    return false;
  }

  return true;
}
