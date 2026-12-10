"use client";

import { useActionState, useState, type ChangeEvent, type ReactNode } from "react";
import { saveProject, type ProjectSaveState } from "@/app/admin/project-actions";
import { slugFromTitle, type ProjectStatus } from "@/lib/admin/project-draft";

const initialState: ProjectSaveState = { error: "", message: "" };

const fieldClass =
  "mt-2 w-full border border-line bg-paper-deep px-3 py-3 font-sans text-base leading-relaxed text-ink outline-none transition-colors duration-200 placeholder:text-muted focus:border-accent";

export type ProjectFormValues = {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  category: string;
  shortDescription: string;
  overview: string;
  stack: string;
  githubUrl: string;
  liveUrl: string;
  docsUrl: string;
  displayOrder: string;
  status: ProjectStatus;
  thumbnailSrc: string | null;
  thumbnailAlt: string;
};

export function ProjectForm({
  values,
  preserveCaseStudy,
  deleteError = false,
}: {
  values: ProjectFormValues;
  preserveCaseStudy: boolean;
  deleteError?: boolean;
}) {
  const [state, action, pending] = useActionState(saveProject, initialState);

  return (
    <ProjectFields
      key={`${values.id}:${values.slug}`}
      values={values}
      preserveCaseStudy={preserveCaseStudy}
      deleteError={deleteError}
      action={action}
      pending={pending}
      state={state}
    />
  );
}

function ProjectFields({
  values,
  preserveCaseStudy,
  deleteError,
  action,
  pending,
  state,
}: {
  values: ProjectFormValues;
  preserveCaseStudy: boolean;
  deleteError: boolean;
  action: (payload: FormData) => void;
  pending: boolean;
  state: ProjectSaveState;
}) {
  const [draft, setDraft] = useState(values);
  const [slugTouched, setSlugTouched] = useState(Boolean(values.id));
  const set = (key: keyof ProjectFormValues) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const value = event.target.value;
    setDraft((current) => {
      if (key === "title" && !slugTouched) {
        return { ...current, title: value, slug: slugFromTitle(value) };
      }

      return { ...current, [key]: value };
    });
  };

  return (
    <form action={action} className="grid gap-16">
      {draft.id ? <input type="hidden" name="id" value={draft.id} /> : null}
      <Section title="Project">
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <Field label="Title" name="title" value={draft.title} onChange={set("title")} />
          <Field
            label="Slug"
            name="slug"
            value={draft.slug}
            hint="This is the public URL: /projects/your-slug"
            onChange={(event) => {
              setSlugTouched(true);
              set("slug")(event);
            }}
          />
          <Field label="Subtitle" name="subtitle" value={draft.subtitle} hint="Shown under the title on the public page." onChange={set("subtitle")} />
          <Field label="Category" name="category" value={draft.category} hint="The small label above the title." onChange={set("category")} />
        </div>
      </Section>
      <Section title="Description">
        <div className="grid gap-8">
          <TextBlock
            label="Short description"
            name="shortDescription"
            value={draft.shortDescription}
            rows={4}
            hint="The summary on the projects list."
            onChange={set("shortDescription")}
          />
          <TextBlock
            label="Full description"
            name="overview"
            value={draft.overview}
            rows={12}
            hint="Separate paragraphs with a blank line."
            onChange={set("overview")}
          />
          <TextBlock
            label="Technologies"
            name="stack"
            value={draft.stack}
            rows={5}
            hint="One technology on each line."
            onChange={set("stack")}
          />
        </div>
      </Section>
      <Section title="Links">
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <Field label="GitHub URL" name="githubUrl" type="url" value={draft.githubUrl} onChange={set("githubUrl")} />
          <Field label="Live demo URL" name="liveUrl" type="url" value={draft.liveUrl} onChange={set("liveUrl")} />
          <Field label="API documentation URL" name="docsUrl" type="url" value={draft.docsUrl} onChange={set("docsUrl")} />
        </div>
      </Section>
      <Section title="Thumbnail and publishing">
        <div className="grid gap-8 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-start">
          <ThumbnailPreview src={draft.thumbnailSrc} alt={draft.thumbnailAlt || draft.title} />
          <div className="grid gap-6">
            <label className="block">
              <span className="font-sans text-sm text-muted">Project thumbnail</span>
              <input name="thumbnail" type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full font-sans text-sm text-muted file:mr-4 file:border file:border-line file:bg-transparent file:px-3 file:py-2 file:font-sans file:text-sm file:text-ink" />
              <span className="mt-2 block font-sans text-sm leading-relaxed text-muted">JPEG, PNG, or WebP, up to 5 MB. Leave this empty to keep the current image.</span>
            </label>
            <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              <Field label="Display order" name="displayOrder" value={draft.displayOrder} onChange={set("displayOrder")} />
              <label className="block min-w-0">
                <span className="font-sans text-sm text-muted">Status</span>
                <select name="status" value={draft.status} onChange={set("status")} className={fieldClass}>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
                <span className="mt-2 block font-sans text-sm leading-relaxed text-muted">Drafts stay off the public site.</span>
              </label>
            </div>
          </div>
        </div>
        {preserveCaseStudy ? (
          <p className="mt-8 max-w-2xl font-sans text-sm leading-relaxed text-muted">
            Problem, features, challenges, and learnings already stored on this project stay as they are.
          </p>
        ) : null}
      </Section>
      <div className="sticky bottom-0 z-10 border-t border-line bg-paper/95 py-4 backdrop-blur-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-h-6 min-w-0 flex-1">
            {pending ? <p className="font-sans text-sm text-muted">Saving the project.</p> : null}
            {!pending && (state.error || deleteError) ? (
              <p role="alert" className="font-sans text-sm leading-relaxed text-ink">
                {state.error || "Could not delete the project."}
              </p>
            ) : null}
            {!pending && !state.error && state.message ? <p className="font-sans text-sm leading-relaxed text-accent-soft">{state.message}</p> : null}
          </div>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex min-h-11 shrink-0 items-center justify-center border border-accent px-5 font-sans text-base text-accent-soft transition-colors duration-200 hover:text-ink disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save project"}
          </button>
        </div>
      </div>
    </form>
  );
}

function ThumbnailPreview({ src, alt }: { src: string | null; alt: string }) {
  return (
    <div className="h-36 overflow-hidden border border-line bg-paper-deep">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <p className="flex h-full items-center px-4 font-sans text-sm text-muted">No thumbnail</p>
      )}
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

function Field({
  label,
  name,
  value,
  onChange,
  type = "text",
  hint,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  hint?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="font-sans text-sm text-muted">{label}</span>
      <input name={name} type={type} value={value} onChange={onChange} className={fieldClass} />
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
