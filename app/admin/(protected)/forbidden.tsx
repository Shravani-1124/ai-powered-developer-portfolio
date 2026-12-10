import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { signOut } from "@/app/admin/actions";

export default function AdminForbidden() {
  return (
    <Container className="pb-4">
      <PageHeader kicker="Admin" title="Access denied" lede="This account is not an admin." />
      <form action={signOut} className="mt-8">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center border-b border-accent pb-px font-sans text-lg text-accent-soft transition-colors duration-200 hover:text-ink"
        >
          Sign out
        </button>
      </form>
    </Container>
  );
}
