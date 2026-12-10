"use client";

import { useActionState, useState, type ChangeEvent, type ReactNode } from "react";
import { saveExperience, type ExperienceSaveState } from "@/app/admin/experience-actions";
import type { ExperienceStatus } from "@/lib/admin/experience-draft";

const initialState: ExperienceSaveState = { error: "", message: "" };

const fieldClass =
  "mt-2 w-full border border-line bg-paper-deep px-3 py-3 font-sans text-base leading-relaxed text-ink outline-none transition-colors duration-200 placeholder:text-muted focus:border-accent";

export type ExperienceFormValues = {
  id: string;
  organisation: string;
  role: string;
  employmentType: string;
  startDate: string;
  endDate: string;
  description: string;
  responsibilities: string;
  achievements: string;
  technologies: string;
  displayOrder: string;
  status: ExperienceStatus;
};

export function ExperienceForm({ values, deleteError = false }: { values: ExperienceFormValues; deleteError?: boolean }) {
  const [state, action, pending] = useActionState(saveExperience, initialState);

  return <ExperienceFields key={values.id} values={values} deleteError={deleteError} action={action} pending={pending} state={state} />;
}

function ExperienceFields({
  values,
  deleteError,
  action,
  pending,
  state,
}: {
  values: ExperienceFormValues;
  deleteError: boolean;
  action: (payload: FormData) => void;
  pending: boolean;
  state: ExperienceSaveState;
}) {
  const [draft, setDraft] = useState(values);
  const set = (key: keyof ExperienceFormValues) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const value = event.target.value;
    setDraft((current) => ({ ...current, [key]: value }));
  };

  return (
    <form action={action} className="grid gap-16">
      {draft.id ? <input type="hidden" name="id" value={draft.id} /> : null}
      <Section title="Role">
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <Field label="Organization" name="organisation" value={draft.organisation} onChange={set("organisation")} />
          <Field label="Role" name="role" value={draft.role} onChange={set("role")} />
          <Field
            label="Employment type"
            name="employmentType"
            value={draft.employmentType}
            hint="Shown with the dates, such as Internship."
            onChange={set("employmentType")}
          />
        </div>
      </Section>
      <Section title="Dates">
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <Field label="Start date" name="startDate" value={draft.startDate} hint="Use the wording on the public page, such as Summer 2026." onChange={set("startDate")} />
          <Field label="End date" name="endDate" value={draft.endDate} hint="Leave this empty if the role is current." onChange={set("endDate")} />
          <Field label="Display order" name="displayOrder" value={draft.displayOrder} onChange={set("displayOrder")} />
          <label className="block min-w-0">
            <span className="font-sans text-sm text-muted">Status</span>
            <select name="status" value={draft.status} onChange={set("status")} className={fieldClass}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
            <span className="mt-2 block font-sans text-sm leading-relaxed text-muted">Drafts stay off the public Experience page.</span>
          </label>
        </div>
      </Section>
      <Section title="The work">
        <div className="grid gap-8">
          <TextBlock label="Description" name="description" value={draft.description} rows={5} hint="The paragraph under the role." onChange={set("description")} />
          <TextBlock
            label="Responsibilities"
            name="responsibilities"
            value={draft.responsibilities}
            rows={5}
            hint="One responsibility on each line."
            onChange={set("responsibilities")}
          />
          <TextBlock label="Achievements" name="achievements" value={draft.achievements} rows={5} hint="One achievement on each line." onChange={set("achievements")} />
          <TextBlock label="Technologies" name="technologies" value={draft.technologies} rows={4} hint="One technology on each line." onChange={set("technologies")} />
        </div>
      </Section>
      <div className="sticky bottom-0 z-10 border-t border-line bg-paper/95 py-4 backdrop-blur-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-h-6 min-w-0 flex-1">
            {pending ? <p className="font-sans text-sm text-muted">Saving the experience.</p> : null}
            {!pending && (state.error || deleteError) ? (
              <p role="alert" className="font-sans text-sm leading-relaxed text-ink">
                {state.error || "Could not delete the experience."}
              </p>
            ) : null}
            {!pending && !state.error && state.message ? <p className="font-sans text-sm leading-relaxed text-accent-soft">{state.message}</p> : null}
          </div>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex min-h-11 shrink-0 items-center justify-center border border-accent px-5 font-sans text-base text-accent-soft transition-colors duration-200 hover:text-ink disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save experience"}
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
