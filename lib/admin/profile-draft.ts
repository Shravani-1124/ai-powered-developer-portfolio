export type EducationDraftInput = {
  id: string;
  credential: string;
  institution: string;
  startDate: string;
  endDate: string;
};

export type ProfileDraftInput = {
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
  education: EducationDraftInput[];
};

export type EducationDraft = {
  id: string;
  credential: string;
  institution: string;
  startDate: string;
  endDate: string | null;
};

export type ProfileDraft = {
  name: string;
  role: string;
  headline: string;
  location: string;
  introduction: string[];
  biography: string[];
  interests: string[];
  email: string;
  githubUrl: string | null;
  linkedinUrl: string | null;
  resumeUrl: string | null;
  education: EducationDraft[];
};

export type ProfileDraftResult = { ok: true; value: ProfileDraft } | { ok: false; error: string };

const idPattern = /^[A-Za-z0-9_-]+$/;

export function joinParagraphs(paragraphs: readonly string[]): string {
  return paragraphs.join("\n\n");
}

export function joinLines(lines: readonly string[]): string {
  return lines.join("\n");
}

export function parseProfileDraft(input: ProfileDraftInput): ProfileDraftResult {
  const name = required(input.name, "Add a full name.");
  if (!name.ok) return name;
  const role = required(input.role, "Add a professional title.");
  if (!role.ok) return role;
  const headline = required(input.headline, "Add a headline.");
  if (!headline.ok) return headline;
  const location = required(input.location, "Add a location.");
  if (!location.ok) return location;
  const introduction = paragraphs(input.introduction, "Add a short introduction.");
  if (!introduction.ok) return introduction;
  const biography = paragraphs(input.biography, "Add an About Me biography.");
  if (!biography.ok) return biography;
  const email = requiredEmail(input.email);
  if (!email.ok) return email;
  const githubUrl = optionalUrl(input.githubUrl, "GitHub");
  if (!githubUrl.ok) return githubUrl;
  const linkedinUrl = optionalUrl(input.linkedinUrl, "LinkedIn");
  if (!linkedinUrl.ok) return linkedinUrl;
  const resumeUrl = optionalUrl(input.resumeUrl, "Resume");
  if (!resumeUrl.ok) return resumeUrl;

  const education: EducationDraft[] = [];

  for (const entry of input.education) {
    if (!idPattern.test(entry.id)) {
      return { ok: false, error: "Could not save the profile." };
    }

    const credential = required(entry.credential, "Add a credential for each education record.");
    if (!credential.ok) return credential;
    const institution = required(entry.institution, "Add an institution for each education record.");
    if (!institution.ok) return institution;
    const startDate = required(entry.startDate, "Add a start date for each education record.");
    if (!startDate.ok) return startDate;
    const endDate = entry.endDate.trim();

    education.push({
      id: entry.id,
      credential: credential.value,
      institution: institution.value,
      startDate: startDate.value,
      endDate: endDate || null,
    });
  }

  return {
    ok: true,
    value: {
      name: name.value,
      role: role.value,
      headline: headline.value,
      location: location.value,
      introduction: introduction.value,
      biography: biography.value,
      interests: lines(input.interests),
      email: email.value,
      githubUrl: githubUrl.value,
      linkedinUrl: linkedinUrl.value,
      resumeUrl: resumeUrl.value,
      education,
    },
  };
}

function required(value: string, error: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = value.trim();
  return trimmed ? { ok: true, value: trimmed } : { ok: false, error };
}

function paragraphs(value: string, error: string): { ok: true; value: string[] } | { ok: false; error: string } {
  const items = value
    .split(/\n\s*\n/)
    .map((item) => item.trim())
    .filter(Boolean);

  return items.length > 0 ? { ok: true, value: items } : { ok: false, error };
}

function lines(value: string): string[] {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

function requiredEmail(value: string): { ok: true; value: string } | { ok: false; error: string } {
  const email = value.trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Add a valid email address." };
  }

  return { ok: true, value: email };
}

function optionalUrl(
  value: string,
  label: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = value.trim();

  if (!trimmed) {
    return { ok: true, value: null };
  }

  try {
    const url = new URL(trimmed);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return { ok: false, error: `${label} needs a full http or https link.` };
    }

    return { ok: true, value: url.toString() };
  } catch {
    return { ok: false, error: `${label} needs a full http or https link.` };
  }
}
