import { signOut } from "@/app/admin/actions";
import { getAdminAccountEmail } from "@/lib/admin/dashboard";

export const instant = false;

export const metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

export default async function AdminSettingsPage() {
  const email = await getAdminAccountEmail();

  return (
    <div className="pb-8">
      <header>
        <p className="font-mono text-xs tracking-[0.08em] text-muted lowercase">Settings</p>
        <h1 className="mt-3 font-display text-4xl font-medium tracking-[-0.03em] md:text-5xl">Account</h1>
        <p className="mt-4 max-w-[36rem] font-sans text-lg leading-relaxed text-muted">
          {email ? `Signed in as ${email}.` : "You are signed in."} Profile text is edited from Profile.
        </p>
      </header>
      <form action={signOut} className="mt-10">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center border-b border-accent pb-px font-sans text-lg text-accent-soft transition-colors duration-200 hover:text-ink"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
