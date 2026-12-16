import { useId } from "react";

interface BubbleLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function BubbleLogo({
  size = 36,
  showWordmark = true,
  className = "",
}: BubbleLogoProps) {
  const uid = useId().replace(/:/g, "");
  const gradId = `bt-grad-${uid}`;
  const shineId = `bt-shine-${uid}`;

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-sm"
      >
        <defs>
          <linearGradient
            id={gradId}
            x1="8"
            y1="6"
            x2="58"
            y2="58"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#5EA9F0" />
            <stop offset="55%" stopColor="#007FFF" />
            <stop offset="100%" stopColor="#A78BFA" />
          </linearGradient>
          <radialGradient id={shineId} cx="32%" cy="28%" r="65%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Main glossy bubble */}
        <circle cx="32" cy="34" r="24" fill={`url(#${gradId})`} />
        <circle cx="32" cy="34" r="24" fill={`url(#${shineId})`} />
        <circle
          cx="32"
          cy="34"
          r="23.25"
          stroke="#FFFFFF"
          strokeOpacity="0.6"
          strokeWidth="1.5"
        />

        {/* Subtle rounded keycap inside bubble */}
        <rect
          x="20"
          y="23"
          width="24"
          height="22"
          rx="6"
          fill="#FFFFFF"
          fillOpacity="0.22"
          stroke="#FFFFFF"
          strokeOpacity="0.75"
          strokeWidth="1.75"
        />

        {/* Stylized 'B' + typing cursor bar inside keycap */}
        <path
          d="M26.5 29.5H31C32.65 29.5 33.8 30.35 33.8 31.7C33.8 32.65 33.15 33.35 32.25 33.65C33.4 33.95 34.15 34.75 34.15 35.95C34.15 37.5 32.85 38.5 31 38.5H26.5V29.5Z"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <line
          x1="38"
          y1="28.5"
          x2="38"
          y2="39.5"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Specular highlight & floating mini-bubbles */}
        <ellipse
          cx="22"
          cy="19"
          rx="4.2"
          ry="2.2"
          transform="rotate(-28 22 19)"
          fill="#FFFFFF"
          fillOpacity="0.8"
        />
        <circle
          cx="51"
          cy="14"
          r="5.5"
          fill="#F6C8E8"
          fillOpacity="0.9"
          stroke="#FFFFFF"
          strokeOpacity="0.8"
          strokeWidth="1.2"
        />
        <circle
          cx="56"
          cy="24"
          r="2.8"
          fill="#7EC8F8"
          fillOpacity="0.9"
          stroke="#FFFFFF"
          strokeOpacity="0.8"
          strokeWidth="1"
        />
      </svg>

      {showWordmark && (
        <span className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
          Bubble<span className="text-[var(--accent)]">Typing</span>
        </span>
      )}
    </span>
  );
}
