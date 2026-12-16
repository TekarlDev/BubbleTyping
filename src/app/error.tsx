"use client";

import { useEffect } from "react";
import Link from "next/link";
import { BubbleLogo } from "@/components/BubbleLogo";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function Error({ error, reset }: ErrorProps) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error(error);
    }
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="w-full max-w-md rounded-3xl border border-[var(--border-card)] bg-[var(--bg-card)] p-8 text-center shadow-lg backdrop-blur-xl">
        <div className="mb-5 flex justify-center">
          <BubbleLogo size={48} showWordmark />
        </div>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          An unexpected error occurred while rendering this page. You can try
          again or return to the home screen.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-strong)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-card)]"
          >
            Back to Typing
          </Link>
        </div>
      </div>
    </div>
  );
}
