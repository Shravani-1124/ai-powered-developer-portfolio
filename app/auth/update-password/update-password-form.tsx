"use client";

import { useActionState } from "react";
import { updatePassword, type RecoveryState } from "@/app/auth/actions";

const initialState: RecoveryState = { error: "", message: "" };
const fieldClassName = "mt-2 w-full border border-line bg-paper-deep px-3 py-3 font-sans text-ink";

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initialState);

  return (
    <form action={action} className="mt-10 max-w-[24rem]">
      <label className="block font-mono text-xs tracking-[0.08em] text-muted lowercase" htmlFor="new-password">
        New password
      </label>
      <input
        id="new-password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        className={fieldClassName}
      />
      <label className="mt-6 block font-mono text-xs tracking-[0.08em] text-muted lowercase" htmlFor="confirm-password">
        Confirm password
      </label>
      <input
        id="confirm-password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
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
        {pending ? "Updating password" : "Update password"}
      </button>
    </form>
  );
}
