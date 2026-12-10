"use client";

import { useActionState, useState, type ChangeEvent, type ReactNode } from "react";
import { saveEducation, type EducationSaveState } from "@/app/admin/education-actions";
import type { EducationStatus } from "@/lib/admin/education-draft";

const initialState: EducationSaveState = { error: "", message: "" };

const fieldClass =
  "mt-2 w-full border border-line bg-paper-deep px-3 py-3 font-sans text-base leading-relaxed text-ink outline-none transition-colors duration-200 placeholder:text-muted focus:border-accent";

export type EducationFormValues = {
  id: string;
  institution: string;
  credential: string;
  startDate: string;
  endDate: string;
  coursework: string;
  displayOrder: string;
  status: EducationStatus;
};

export function EducationForm({ values, deleteError = false }: { values: EducationFormValues; deleteError?: boolean }) {
  const [state, action, pending] = useActionState(saveEducation, initialState);

  return <EducationFields key={values.id} values={values} deleteError={deleteError} action={action} pending={pending} state={state} />;
}

function EducationFields({
  values,
  deleteError,
  action,
  pending,
  state,
}: {
  values: EducationFormValues;
  deleteError: boolean;
  action: (payload: FormData) => void;
  pending: boolean;
  state: EducationSaveState;
}) {
  const [draft, setDraft] = useState(values);
  const set = (key: keyof EducationFormValues) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setDraft((current) => ({ ...current, [key]: event.target.value }));
  };

  return (
    <form action={action} className="grid gap-16">
      {draft.id ? <input type="hidden" name="id" value={draft.id} /> : null}
      <Section title="Credential">
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <Field label="Institution" name="institution" value={draft.institution} onChange={set("institution")} />
          <Field
            label="Credential"
            name="credential"
            value={draft.credential}
            hint="The degree line on the public page, including the field of study."
            onChange={set("credential")}
          />
        </div>
      </Section>
      <Section title="Dates">
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <Field label="Start date" name="startDate" value={draft.startDate} hint="Use the wording on the public page, such as 2024." onChange={set("startDate")} />
          <Field label="End date" name="endDate" value={draft.endDate} hint="Leave this empty while the program is in progress, or write Present." onChange={set("endDate")} />
          <Field label="Display order" name="displayOrder" value={draft.displayOrder} onChange={set("displayOrder")} />
          <label className="block min-w-0">
            <span className="font-sans text-sm text-muted">Status</span>
            <select name="status" value={draft.status} onChange={set("status")} className={fieldClass}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
            <span className="mt-2 block font-sans text-sm leading-relaxed text-muted">Drafts stay off the public Education page.</span>
          </label>
        </div>
      </Section>
      <Section title="Coursework">
        <TextBlock label="Coursework" name="coursework" value={draft.coursework} rows={8} hint="One course on each line." onChange={set("coursework")} />
      </Section>
      <div className="sticky bottom-0 z-10 border-t border-line bg-paper/95 py-4 backdrop-blur-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-h-6 min-w-0 flex-1">
            {pending ? <p className="font-sans text-sm text-muted">Saving education.</p> : null}
            {!pending && (state.error || deleteError) ? (
              <p role="alert" className="font-sans text-sm leading-relaxed text-ink">
                {state.error || "Could not delete the education record."}
              </p>
            ) : null}
            {!pending && !state.error && state.message ? <p className="font-sans text-sm leading-relaxed text-accent-soft">{state.message}</p> : null}
          </div>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex min-h-11 shrink-0 items-center justify-center border border-accent px-5 font-sans text-base text-accent-soft transition-colors duration-200 hover:text-ink disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save education"}
          </button>
        </div>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-12">
      <h2 className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">{title}</h2>
      <div className="mt-8">{children}</div>
    </section>
  );
}

function Field({
  label,
  name,
  value,
  onChange,
  hint,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  hint?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="font-sans text-sm text-muted">{label}</span>
      <input name={name} value={value} onChange={onChange} className={fieldClass} />
      {hint ? <span className="mt-2 block font-sans text-sm leading-relaxed text-muted">{hint}</span> : null}
    </label>
  );
}

function TextBlock({
  label,
  name,
  value,
  rows,
  hint,
  onChange,
}: {
  label: string;
  name: string;
  value: string;
  rows: number;
  hint: string;
  onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
}) {
  return (
    <label className="block">
      <span className="font-sans text-sm text-muted">{label}</span>
      <textarea name={name} value={value} rows={rows} onChange={onChange} className={fieldClass} />
      <span className="mt-2 block font-sans text-sm leading-relaxed text-muted">{hint}</span>
    </label>
  );
}
