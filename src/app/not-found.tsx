import Link from "next/link";
import { BubbleLogo } from "@/components/BubbleLogo";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="w-full max-w-md rounded-3xl border border-[var(--border-card)] bg-[var(--bg-card)] p-8 text-center shadow-lg backdrop-blur-xl">
        <div className="mb-5 flex justify-center">
          <BubbleLogo size={48} showWordmark />
        </div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">
          404
        </p>
        <h1 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          This bubble popped! The page you&apos;re looking for doesn&apos;t exist or
          has been moved.
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
          >
            Back to Typing
          </Link>
        </div>
      </div>
    </div>
  );
}
