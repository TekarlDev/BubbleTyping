import type { KeystrokeSample } from "./typing";

export interface AuthUser {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  createdAt: number;
}

export interface AuthMeResponse {
  user: AuthUser | null;
  providers: {
    github: boolean;
    google: boolean;
  };
}

export interface ScoreSubmissionPayload {
  clientId?: string;
  mode: string;
  subMode: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  arcadeScore?: number;
  arcadeWave?: number;
  durationMs: number;
  seed?: string;
  isDaily?: boolean;
  telemetry?: KeystrokeSample[];
}

export interface LeaderboardEntry {
  id: string;
  rank: number;
  displayName: string;
  avatarUrl: string | null;
  mode: string;
  subMode: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  arcadeScore: number | null;
  arcadeWave: number | null;
  createdAt: number;
}

export interface ShareCreatePayload {
  displayName?: string;
  mode: string;
  subMode: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  arcadeScore?: number;
  arcadeWave?: number;
  seed?: string;
}

export interface SharedResultData {
  id: string;
  displayName: string;
  mode: string;
  subMode: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  arcadeScore: number | null;
  arcadeWave: number | null;
  seed: string | null;
  createdAt: number;
}
