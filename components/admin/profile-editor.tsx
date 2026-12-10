"use client";

import { useActionState, useState, type ChangeEvent, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { saveProfile, type ProfileSaveState } from "@/app/admin/profile-actions";
import { PortraitUpload } from "@/components/admin/portrait-upload";
import { ProfilePortrait } from "@/components/ui/ProfilePortrait";
import type { ProfileEditorRecord } from "@/lib/admin/profile";
import { displayedPortrait } from "@/lib/content/profile-portrait";

const initialState: ProfileSaveState = { error: "", message: "" };

const fieldClass =
  "mt-2 w-full border border-line bg-paper-deep px-3 py-3 font-sans text-base leading-relaxed text-ink outline-none transition-colors duration-200 placeholder:text-muted focus:border-accent";

export function ProfileEditor({ record }: { record: ProfileEditorRecord }) {
  const [state, action, pending] = useActionState(saveProfile, initialState);

  return <ProfileForm key={record.revision} record={record} action={action} pending={pending} state={state} />;
}

function ProfileForm({
  record,
  action,
  pending,
  state,
}: {
  record: ProfileEditorRecord;
  action: (payload: FormData) => void;
  pending: boolean;
  state: ProfileSaveState;
}) {
  const [draft, setDraft] = useState(record);
  const set = (key: keyof ProfileEditorRecord) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setDraft((current) => ({ ...current, [key]: event.target.value }));
  };

  return (
    <div className="grid gap-16">
      <PortraitUpload
        portrait={draft.portrait}
        name={draft.name}
        role={draft.role}
        headline={draft.headline}
        onSaved={(portrait) => setDraft((current) => ({ ...current, portrait }))}
      />
      <form action={action} className="grid gap-16">
        <Section title="Basic information">
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <Field label="Full name" name="name" value={draft.name} onChange={set("name")} />
            <Field label="Professional title" name="role" value={draft.role} onChange={set("role")} />
            <Field label="Headline" name="headline" value={draft.headline} onChange={set("headline")} />
            <Field label="Location" name="location" value={draft.location} onChange={set("location")} />
          </div>
        </Section>
        <Section title="Your story">
          <div className="grid gap-8">
            <TextBlock
              label="Short introduction"
              name="introduction"
              value={draft.introduction}
              rows={5}
              hint="Separate paragraphs with a blank line."
              onChange={set("introduction")}
            />
            <TextBlock
              label="About Me biography"
              name="biography"
              value={draft.biography}
              rows={14}
              hint="Separate paragraphs with a blank line. This is the biography on the public About page."
              onChange={set("biography")}
            />
            <TextBlock
              label="Areas of interest"
              name="interests"
              value={draft.interests}
              rows={6}
              hint="One interest on each line."
              onChange={set("interests")}
            />
          </div>
        </Section>
        <Section title="Education">
          <EducationFields record={draft} onChange={setDraft} />
        </Section>
        <Section title="Connect">
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <Field label="Email" name="email" type="email" value={draft.email} onChange={set("email")} />
            <Field label="GitHub" name="githubUrl" type="url" value={draft.githubUrl} onChange={set("githubUrl")} />
            <Field label="LinkedIn" name="linkedinUrl" type="url" value={draft.linkedinUrl} onChange={set("linkedinUrl")} />
            <Field label="Resume URL" name="resumeUrl" type="url" value={draft.resumeUrl} onChange={set("resumeUrl")} />
          </div>
        </Section>
        <AboutPreview draft={draft} />
        <div className="sticky bottom-0 z-10 border-t border-line bg-paper/95 py-4 backdrop-blur-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-h-6 min-w-0 flex-1">
              {pending ? <p className="font-sans text-sm text-muted">Saving the profile.</p> : null}
              {!pending && state.error ? (
                <p role="alert" className="font-sans text-sm leading-relaxed text-ink">
                  {state.error}
                </p>
              ) : null}
              {!pending && state.message ? <p className="font-sans text-sm leading-relaxed text-accent-soft">{state.message}</p> : null}
            </div>
            <button
              type="submit"
              disabled={pending}
              className="inline-flex min-h-11 shrink-0 items-center justify-center border border-accent px-5 font-sans text-base text-accent-soft transition-colors duration-200 hover:text-ink disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save profile"}
            </button>
          </div>
        </div>
      </form>
    </div>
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

function EducationFields({
  record,
  onChange,
}: {
  record: ProfileEditorRecord;
  onChange: Dispatch<SetStateAction<ProfileEditorRecord>>;
}) {
  if (record.education.length === 0) {
    return <p className="font-sans text-base text-muted">No education records yet. The Education section can hold them later.</p>;
  }

  return (
    <div className="grid gap-12">
      {record.education.map((entry, index) => (
        <fieldset key={entry.id} className="grid gap-6">
          <legend className="font-sans text-base text-ink">{entry.credential || "Education record"}</legend>
          <input type="hidden" name="educationId" value={entry.id} />
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <Field
              label="Credential"
              name={`educationCredential:${entry.id}`}
              value={entry.credential}
              onChange={(event) => updateEducation(onChange, index, "credential", event.target.value)}
            />
            <Field
              label="Institution"
              name={`educationInstitution:${entry.id}`}
              value={entry.institution}
              onChange={(event) => updateEducation(onChange, index, "institution", event.target.value)}
            />
            <Field
              label="Start"
              name={`educationStart:${entry.id}`}
              value={entry.startDate}
              onChange={(event) => updateEducation(onChange, index, "startDate", event.target.value)}
            />
            <Field
              label="End"
              name={`educationEnd:${entry.id}`}
              value={entry.endDate}
              onChange={(event) => updateEducation(onChange, index, "endDate", event.target.value)}
            />
          </div>
        </fieldset>
      ))}
    </div>
  );
}

function updateEducation(
  onChange: Dispatch<SetStateAction<ProfileEditorRecord>>,
  index: number,
  key: "credential" | "institution" | "startDate" | "endDate",
  value: string,
) {
  onChange((current) => ({
    ...current,
    education: current.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, [key]: value } : entry)),
  }));
}

function AboutPreview({ draft }: { draft: ProfileEditorRecord }) {
  const biography = draft.biography
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const interests = draft.interests
    .split("\n")
    .map((interest) => interest.trim())
    .filter(Boolean);
  const portrait = displayedPortrait(draft.portrait, draft.name);

  return (
    <section aria-label="Public About preview" className="border-t border-line pt-12">
      <h2 className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">About preview</h2>
      <div className="mt-8 grid items-start gap-10 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-12">
        <ProfilePortrait {...portrait} />
        <div className="min-w-0">
          {biography.length > 0 ? (
            biography.map((paragraph, index) => (
              <p key={`${index}-${paragraph}`} className="mt-6 max-w-xl font-sans text-lg leading-relaxed text-ink first:mt-0">
                {paragraph}
              </p>
            ))
          ) : (
            <p className="font-sans text-lg text-muted">The biography will appear here.</p>
          )}
          {interests.length > 0 ? (
            <>
              <h3 className="mt-12 font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Interests</h3>
              <ul className="mt-4 max-w-xl">
                {interests.map((interest) => (
                  <li key={interest} className="border-t border-line py-3 font-sans text-base text-ink last:border-b">
                    {interest}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Field({
  label,
  name,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  name: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  type?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="font-sans text-sm text-muted">{label}</span>
      <input name={name} type={type} value={value} onChange={onChange} className={fieldClass} />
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
