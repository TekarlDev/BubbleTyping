import React, { Suspense } from "react";
import { TypingStage } from "@/components/typing/TypingStage";

export default function HomePage() {
  return (
    <div className="flex-1 w-full px-4 py-8 sm:py-12">
      <Suspense
        fallback={
          <div className="w-full max-w-5xl mx-auto py-16 text-center text-sm opacity-70">
            Loading typing stage...
          </div>
        }
      >
        <TypingStage />
      </Suspense>
    </div>
  );
}
