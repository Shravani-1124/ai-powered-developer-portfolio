import { recoveryHashGrant } from "@/lib/auth/recovery";

const UPDATE_PATH = "/auth/update-password";
const FAILURE_PATH = "/auth/update-password?error=link";

let recoveryHashClaimed = false;

function continueTo(path: string) {
  window.location.assign(new URL(path, window.location.origin).toString());
}

/**
 * Completes a default-template recovery link when Supabase put the session in the URL fragment.
 * The fragment never reaches the server, so this runs in the browser and posts the tokens once.
 */
export function startRecoveryHashForwarder(fallback?: string): void {
  if (recoveryHashClaimed) {
    return;
  }

  const grant = recoveryHashGrant(window.location.hash);

  if (grant.kind === "ignore") {
    if (fallback) {
      window.location.replace(fallback);
    }
    return;
  }

  recoveryHashClaimed = true;
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);

  if (grant.kind === "error") {
    continueTo(FAILURE_PATH);
    return;
  }

  void window
    .fetch("/auth/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ accessToken: grant.accessToken, refreshToken: grant.refreshToken }),
    })
    .then((response) => {
      continueTo(response.ok ? UPDATE_PATH : FAILURE_PATH);
    })
    .catch(() => {
      continueTo(FAILURE_PATH);
    });
}

export function recoveryHashFallback(pathname: string): string | undefined {
  if (pathname === "/auth/confirm" || pathname === "/auth/confirm/fragment") {
    return FAILURE_PATH;
  }

  return undefined;
}
