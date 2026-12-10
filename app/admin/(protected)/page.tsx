import { ProfileEditor } from "@/components/admin/profile-editor";
import { getProfileEditor } from "@/lib/admin/profile";

export const instant = false;

export const metadata = {
  title: "Profile",
  robots: { index: false, follow: false },
};

export default async function AdminProfilePage() {
  const record = await getProfileEditor();

  return (
    <div className="pb-8">
      <header className="mb-16 max-w-2xl">
        <p className="font-mono text-[11px] tracking-[0.18em] text-muted uppercase">Profile</p>
        <h1 className="mt-5 font-display text-5xl font-medium tracking-[-0.03em] text-ink md:text-6xl">Your identity.</h1>
        <p className="mt-5 font-sans text-lg leading-relaxed text-muted">
          The name, story, and links read by the public site.
        </p>
      </header>
      <ProfileEditor record={record} />
    </div>
  );
}
