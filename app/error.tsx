"use client";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ErrorPage({ reset }: ErrorPageProps) {
  return (
    <div className="mx-auto w-full max-w-[1080px] px-6 pt-16 pb-4 md:px-10 lg:px-[72px]">
      <p className="font-sans text-[13px] text-muted">Error</p>
      <h1 className="mt-3 font-display text-[clamp(2.5rem,6vw,3.5rem)] font-medium leading-[0.96] tracking-[-0.03em] text-balance">
        This page could not be displayed.
      </h1>
      <button
        type="button"
        onClick={reset}
        className="mt-8 border-b border-accent pb-px font-sans text-lg text-accent-soft transition-colors duration-200 hover:text-ink"
      >
        Try again
      </button>
    </div>
  );
}
