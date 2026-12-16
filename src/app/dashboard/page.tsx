import React from "react";
import { StatsDashboard } from "@/components/dashboard/StatsDashboard";

export default function DashboardPage() {
  return (
    <div className="flex-1 w-full px-4 py-8 sm:py-10">
      <StatsDashboard />
    </div>
  );
}
