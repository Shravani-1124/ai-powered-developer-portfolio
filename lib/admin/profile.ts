import { joinLines, joinParagraphs, type ProfileDraft } from "@/lib/admin/profile-draft";
import { createSessionClient } from "@/lib/supabase/session";

export type ProfilePortrait = {
  alt: string;
  src?: string;
  storagePath?: string;
};

export type ProfileEditorRecord = {
  revision: string;
  name: string;
  role: string;
  headline: string;
  location: string;
  introduction: string;
  biography: string;
  interests: string;
  email: string;
  githubUrl: string;
  linkedinUrl: string;
  resumeUrl: string;
  portrait: ProfilePortrait | null;
  education: {
    id: string;
    credential: string;
    institution: string;
    startDate: string;
    endDate: string;
  }[];
};

const PROFILE_ID = "site";

type QueryResult = { data: unknown; error: { message: string } | null };

type ProfileClient = {
  from(table: string): {
    select(columns: string): {
      eq(column: string, value: string): {
        maybeSingle(): Promise<QueryResult>;
        order(column: string, options: { ascending: boolean }): Promise<QueryResult>;
      };
      order(column: string, options: { ascending: boolean }): Promise<QueryResult>;
    };
    update(values: Record<string, unknown>): {
      eq(column: string, value: string): {
        select(columns: string): {
          maybeSingle(): Promise<QueryResult>;
        };
      };
    };
  };
};

function readError(): Error {
  return new Error("Could not read the profile.");
}

function saveError(): Error {
  return new Error("Could not save the profile.");
}

function textValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function portraitValue(value: unknown): ProfilePortrait | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const alt = textValue(record.alt);
  const src = textValue(record.src);
  const storagePath = textValue(record.storagePath);

  if (!alt && !src && !storagePath) {
    return null;
  }

  return {
    alt,
    ...(src ? { src } : {}),
    ...(storagePath ? { storagePath } : {}),
  };
}

async function profileClient(): Promise<ProfileClient> {
  const client: unknown = await createSessionClient();
  return client as ProfileClient;
}

export async function getProfileEditor(): Promise<ProfileEditorRecord> {
  const supabase = await profileClient();
  const [profile, contact, education] = await Promise.all([
    supabase
      .from("profiles")
      .select("name, role, institution, headline, introduction, biography, interests, portrait, updated_at")
      .eq("id", PROFILE_ID)
      .maybeSingle(),
    supabase
      .from("contact")
      .select("email, linkedin_url, github_url, resume_url, updated_at")
      .eq("id", PROFILE_ID)
      .maybeSingle(),
    supabase.from("education").select("id, credential, institution, start_date, end_date").order("display_order", { ascending: true }),
  ]);

  if (profile.error || contact.error || education.error || !profile.data || !contact.data) {
    throw readError();
  }

  const profileRow = profile.data as Record<string, unknown>;
  const contactRow = contact.data as Record<string, unknown>;
  const educationRows = Array.isArray(education.data) ? education.data : [];

  return {
    revision: `${textValue(profileRow.updated_at)}:${textValue(contactRow.updated_at)}`,
    name: textValue(profileRow.name),
    role: textValue(profileRow.role),
    headline: textValue(profileRow.headline),
    location: textValue(profileRow.institution),
    introduction: joinParagraphs(textList(profileRow.introduction)),
    biography: joinParagraphs(textList(profileRow.biography)),
    interests: joinLines(textList(profileRow.interests)),
    email: textValue(contactRow.email),
    githubUrl: textValue(contactRow.github_url),
    linkedinUrl: textValue(contactRow.linkedin_url),
    resumeUrl: textValue(contactRow.resume_url),
    portrait: portraitValue(profileRow.portrait),
    education: educationRows.flatMap((row) => {
      if (!row || typeof row !== "object") {
        return [];
      }

      const record = row as Record<string, unknown>;
      const id = textValue(record.id);

      if (!id) {
        return [];
      }

      return [
        {
          id,
          credential: textValue(record.credential),
          institution: textValue(record.institution),
          startDate: textValue(record.start_date),
          endDate: textValue(record.end_date),
        },
      ];
    }),
  };
}

async function updateRow(supabase: ProfileClient, table: string, id: string, values: Record<string, unknown>) {
  const { data, error } = await supabase.from(table).update(values).eq("id", id).select("id").maybeSingle();

  if (error || !data) {
    throw saveError();
  }
}

/** Updates the existing profile and contact singletons, plus existing education rows. Portrait storage is left untouched. */
export async function saveProfileEditor(draft: ProfileDraft): Promise<void> {
  const supabase = await profileClient();

  await updateRow(supabase, "profiles", PROFILE_ID, {
    name: draft.name,
    role: draft.role,
    institution: draft.location,
    headline: draft.headline,
    introduction: draft.introduction,
    biography: draft.biography,
    interests: draft.interests,
  });
  await updateRow(supabase, "contact", PROFILE_ID, {
    email: draft.email,
    github_url: draft.githubUrl,
    linkedin_url: draft.linkedinUrl,
    resume_url: draft.resumeUrl,
  });

  for (const entry of draft.education) {
    await updateRow(supabase, "education", entry.id, {
      credential: entry.credential,
      institution: entry.institution,
      start_date: entry.startDate,
      end_date: entry.endDate,
    });
  }
}
