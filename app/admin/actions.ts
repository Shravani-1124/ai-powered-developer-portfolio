"use server";

import { redirect } from "next/navigation";
import { adminAuthConfigured } from "@/lib/admin/access";
import { createSessionClient } from "@/lib/supabase/session";

export type SignInState = {
  error: string;
};

function currentEnv() {
  return {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
  };
}

export async function signIn(_state: SignInState, formData: FormData): Promise<SignInState> {
  if (!adminAuthConfigured(currentEnv())) {
    return { error: "Admin sign-in is not configured." };
  }

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Enter an email and password." };
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: "Could not sign in." };
  }

  redirect("/admin");
}

export async function signOut() {
  if (adminAuthConfigured(currentEnv())) {
    const supabase = await createSessionClient();
    await supabase.auth.signOut();
  }

  redirect("/admin/login");
}
