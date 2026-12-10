"use client";

import { useEffect } from "react";
import { recoveryHashFallback, startRecoveryHashForwarder } from "@/lib/auth/recovery-fragment";

/** Invisible. Reads a recovery fragment on the default email redirect and continues the server flow. */
export function RecoveryHashForwarder() {
  useEffect(() => {
    startRecoveryHashForwarder(recoveryHashFallback(window.location.pathname));
  }, []);

  return null;
}
