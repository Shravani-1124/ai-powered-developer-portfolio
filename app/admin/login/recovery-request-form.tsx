"use client";

import { useActionState } from "react";
import { requestPasswordReset, type RecoveryState } from "@/app/auth/actions";

const initialState: RecoveryState = { error: "", message: "" };
const fieldClassName = "mt-2 w-full border border-line bg-paper-deep px-3 py-3 font-sans text-ink";

export function RecoveryRequestForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, initialState);

  return (
    <form action={action} className="mt-12 max-w-[24rem] border-t border-line pt-8">
      <p className="font-sans text-[15px] leading-relaxed text-muted">Forgot your password? Request a recovery link.</p>
      <label className="mt-6 block font-mono text-xs tracking-[0.08em] text-muted lowercase" htmlFor="recovery-email">
        Email
      </label>
      <input id="recovery-email" name="email" type="email" autoComplete="username" required className={fieldClassName} />
      {state.error ? (
        <p role="alert" className="mt-6 font-sans text-[15px] text-accent-soft">
          {state.error}
        </p>
      ) : null}
      {state.message ? <p className="mt-6 font-sans text-[15px] text-ink">{state.message}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-8 inline-flex min-h-11 items-center border-b border-accent pb-px font-sans text-lg text-accent-soft transition-colors duration-200 hover:text-ink disabled:opacity-60"
      >
        {pending ? "Sending link" : "Email a recovery link"}
      </button>
    </form>
  );
}
