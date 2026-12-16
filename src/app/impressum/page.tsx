import { ImpressumClient } from "@/components/legal/ImpressumClient";

export const dynamic = "force-dynamic";

export default function ImpressumPage() {
  const operator = process.env.IMPRINT_OPERATOR?.trim() || "tech-karl.dev";
  const name = process.env.IMPRINT_NAME?.trim() || null;
  const address = process.env.IMPRINT_ADDRESS?.trim() || null;
  const email = process.env.IMPRINT_EMAIL?.trim() || "contact@tech-karl.dev";

  return (
    <ImpressumClient
      imprint={{
        operator,
        name,
        address,
        email,
      }}
    />
  );
}
