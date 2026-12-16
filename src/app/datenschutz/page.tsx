import { DatenschutzClient } from "@/components/legal/DatenschutzClient";

export const dynamic = "force-dynamic";

export default function DatenschutzPage() {
  const contactEmail = process.env.IMPRINT_EMAIL?.trim() || "contact@tech-karl.dev";

  return <DatenschutzClient contactEmail={contactEmail} />;
}
