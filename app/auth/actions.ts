"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuthConfigured } from "@/lib/admin/access";
import { passwordRecoveryRedirect, recoveryEmailFailure, requestOrigin, validatePasswordChoice } from "@/lib/auth/recovery";
import { createSessionClient } from "@/lib/supabase/session";

export type RecoveryState = {
  error: string;
  message: string;
};

const initialRecovery: RecoveryState = { error: "", message: "" };

function currentEnv() {
  return {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
  };
}

export async function requestPasswordReset(_state: RecoveryState, formData: FormData): Promise<RecoveryState> {
  if (!adminAuthConfigured(currentEnv())) {
    return { ...initialRecovery, error: "Password recovery is not configured." };
  }

  const email = String(formData.get("email") ?? "").trim();

  if (!email) {
    return { ...initialRecovery, error: "Enter an email address." };
  }

  const origin = requestOrigin(await headers());

  if (!origin) {
    console.error("[auth] password recovery email failed", { category: "origin" });
    return { ...initialRecovery, error: "Could not send a recovery email." };
  }

  const redirectTo = passwordRecoveryRedirect(origin);
  const supabase = await createSessionClient({ recoveryRedirectTo: redirectTo });
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo,
  });

  if (error) {
    const failure = recoveryEmailFailure(error);
    console.error("[auth] password recovery email failed", {
      category: failure.category,
      name: error.name,
      status: error.status ?? null,
      code: error.code ?? null,
      message: failure.safeMessage,
    });
    return { ...initialRecovery, error: failure.userMessage };
  }

  return {
    error: "",
    message: "If that email belongs to an account, a recovery link is on its way.",
  };
}

export async function updatePassword(_state: RecoveryState, formData: FormData): Promise<RecoveryState> {
  const validation = validatePasswordChoice(String(formData.get("password") ?? ""), String(formData.get("confirm") ?? ""));

  if (!validation.ok) {
    return { ...initialRecovery, error: validation.error };
  }

  if (!adminAuthConfigured(currentEnv())) {
    return { ...initialRecovery, error: "Password recovery is not configured." };
  }

  const supabase = await createSessionClient();
  const { data, error: sessionError } = await supabase.auth.getUser();

  if (sessionError || !data.user) {
    return { ...initialRecovery, error: "This recovery link is invalid or has expired." };
  }

  const { error } = await supabase.auth.updateUser({ password: String(formData.get("password") ?? "") });

  if (error) {
    return { ...initialRecovery, error: "Could not update the password." };
  }

  await supabase.auth.signOut();
  redirect("/admin/login?reset=success");
}
