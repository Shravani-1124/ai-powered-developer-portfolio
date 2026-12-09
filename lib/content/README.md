# Portfolio content

Public pages read `getPortfolio()` from `repository.ts`. They do not contain project or biography copy. Every read method returns a promise, and pages await it.

The current source is the TypeScript files in `data/` until both `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are set. Then `getPortfolio()` reads Supabase with the publishable key, and row level security plus the repository hide drafts. The service-role key is only for the seed script. Pages do not change.

## Add a project

Append one object to `data/projects.ts`.

```ts
{
  id: "new-project",
  slug: "new-project",
  title: "Project title",
  subtitle: "One-line subtitle",
  shortDescription: "The sentence shown on the project card.",
  overview: ["Longer case-study paragraphs."],
  stack: ["TypeScript"],
  featuresLabel: "Key features",
  features: ["First feature."],
  learningsLabel: "What I learned",
  learnings: ["What the project taught you."],
  images: [],
  category: "Full-stack Development",
  status: "published",
  featured: true,
  displayOrder: 6,
}
```

`slug` becomes `/projects/new-project`. Use a new `displayOrder` to place it. Set `featured` to `false` to keep it off the homepage while it remains on the projects page.

Leave these off until you have real copy or a real URL:

- `problem`, `solution`, and `challenges`
- `githubUrl`, `liveUrl`, and `docsUrl` — set a URL string to show View Source, Live Demo, or API Docs. Omit the field, or set it to `null`, to hide that link. Empty links are not shown.
- `images` — an empty array keeps the current empty frame. To show a picture, add `{ id, alt, src: "/projects/new-project.jpg" }` and put the file in `public/projects/`.
- `startDate` and `endDate` — written as you want them read, for example `"May 2026"` and `"July 2026"`.
- `cardMeta` — the small mono line when there is no date range.
- `progressNote` — a public note such as `"In development"`. This is separate from `status`.

`status: "draft"` hides the project from the homepage, the project index, and its URL.

## Add experience

Append one object to `data/experience.ts`.

```ts
{
  id: "organisation-role",
  organisation: "Organisation",
  role: "Role",
  startDate: "Summer 2026",
  description: "One short description.",
  responsibilities: ["What you did."],
  achievements: [],
  technologies: [],
  status: "published",
  displayOrder: 2,
}
```

`employmentType`, `achievements`, and `technologies` appear only when they have text. `status: "draft"` hides the entry.

Education lives in `data/education.ts`, leadership in `data/leadership.ts`, skills in `data/skills.ts`, achievements in `data/achievements.ts`, the biography in `data/profile.ts`, and email plus profile links in `data/contact.ts`.

## Future Supabase shape

Do not add the client until the admin dashboard is ready. `lib/admin/contract.ts` lists the writes that dashboard will make. Public pages must keep using `PortfolioRepository`, which returns published rows only.

Planned tables: `profiles`, `contact`, `projects`, `experience`, `education`, `skill_groups`, `skill_items`, `achievements`, `leadership`. Image files go in a Storage bucket; `images` and `portrait` store the public URL in `src` and the object path in `storagePath`.

Row Level Security:

- Anonymous and signed-in visitors can `SELECT` portfolio rows where `status = 'published'`.
- Profile, contact, and skills are public reads of the published site content.
- Insert, update, and delete require an admin role.
- Storage reads are public for published image paths. Uploads require the admin role.

No admin route should ship before that authentication and these policies exist.
