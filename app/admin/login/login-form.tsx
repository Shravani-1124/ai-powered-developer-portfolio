"use client";

import { useActionState } from "react";
import { signIn, type SignInState } from "@/app/admin/actions";

const initialState: SignInState = { error: "" };

const fieldClassName = "mt-2 w-full border border-line bg-paper-deep px-3 py-3 font-sans text-ink";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, initialState);

  return (
    <form action={action} className="mt-10 max-w-[24rem]">
      <label className="block font-mono text-xs tracking-[0.08em] text-muted lowercase" htmlFor="admin-email">
        Email
      </label>
      <input id="admin-email" name="email" type="email" autoComplete="username" required className={fieldClassName} />
      <label className="mt-6 block font-mono text-xs tracking-[0.08em] text-muted lowercase" htmlFor="admin-password">
        Password
      </label>
      <input
        id="admin-password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        className={fieldClassName}
      />
      {state.error ? (
        <p role="alert" className="mt-6 font-sans text-[15px] text-accent-soft">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-8 inline-flex min-h-11 items-center border-b border-accent pb-px font-sans text-lg text-accent-soft transition-colors duration-200 hover:text-ink disabled:opacity-60"
      >
        {pending ? "Signing in" : "Sign in"}
      </button>
    </form>
  );
}
