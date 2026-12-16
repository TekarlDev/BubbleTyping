import React from "react";
import { BubblePopGame } from "@/components/arcade/BubblePopGame";

export default function ArcadePage() {
  return (
    <div className="flex-1 w-full px-4 py-6 sm:py-10">
      <BubblePopGame />
    </div>
  );
}
