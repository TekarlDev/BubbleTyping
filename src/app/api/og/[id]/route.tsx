import { ImageResponse } from "next/og";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { sharedResults } from "@/db/schema";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const db = getDb();
  const result = db
    .select()
    .from(sharedResults)
    .where(eq(sharedResults.id, id))
    .get();

  if (!result) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            background: "linear-gradient(135deg, #0b192c 0%, #003566 100%)",
            color: "#ffffff",
            fontFamily: "sans-serif",
          }}
        >
          <div style={{ fontSize: 48, fontWeight: 700 }}>BubbleTyping 2.0</div>
          <div style={{ fontSize: 24, color: "#93c5fd", marginTop: 12 }}>
            Shared result not found
          </div>
        </div>
      ),
      { width: 1200, height: 630 }
    );
  }

  const isArcade = result.mode === "arcade";
  const primaryValue = isArcade
    ? `${(result.arcadeScore ?? 0).toLocaleString()}`
    : `${Math.round(result.wpm)}`;
  const primaryLabel = isArcade ? "ARCADE SCORE" : "WPM";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #0b192c 0%, #003566 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 34, fontWeight: 700, color: "#ffffff" }}>
              BubbleTyping 2.0
            </div>
            <div style={{ fontSize: 22, color: "#93c5fd", marginTop: 8 }}>
              {`${result.displayName}  •  ${result.mode.toUpperCase()} (${result.subMode})  •  ${result.language.toUpperCase()}`}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "10px 22px",
              borderRadius: 999,
              backgroundColor: "rgba(56, 189, 248, 0.18)",
              border: "2px solid rgba(56, 189, 248, 0.4)",
              color: "#38bdf8",
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            CHALLENGE CARD
          </div>
        </div>

        {/* Center Metrics */}
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            padding: "32px 40px",
            borderRadius: 28,
            backgroundColor: "rgba(255, 255, 255, 0.08)",
            border: "1px solid rgba(255, 255, 255, 0.16)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 20, color: "#94a3b8", fontWeight: 600 }}>
              {primaryLabel}
            </div>
            <div
              style={{
                fontSize: 112,
                fontWeight: 800,
                color: "#38bdf8",
                lineHeight: 1,
                marginTop: 8,
              }}
            >
              {primaryValue}
            </div>
          </div>

          <div style={{ display: "flex", gap: 48 }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 18, color: "#94a3b8", fontWeight: 600 }}>
                {isArcade ? "WAVE" : "RAW WPM"}
              </div>
              <div style={{ fontSize: 48, fontWeight: 700, marginTop: 8 }}>
                {isArcade ? `${result.arcadeWave ?? 1}` : `${Math.round(result.rawWpm)}`}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 18, color: "#94a3b8", fontWeight: 600 }}>
                ACCURACY
              </div>
              <div
                style={{
                  fontSize: 48,
                  fontWeight: 700,
                  color: "#4ade80",
                  marginTop: 8,
                }}
              >
                {`${result.accuracy}%`}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 18, color: "#94a3b8", fontWeight: 600 }}>
                CONSISTENCY
              </div>
              <div style={{ fontSize: 48, fontWeight: 700, marginTop: 8 }}>
                {`${result.consistency}%`}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 20,
            color: "#94a3b8",
          }}
        >
          <div>bubbletyping.tech-karl.dev</div>
          <div>
            {new Date(result.createdAt).toISOString().slice(0, 10)}
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
