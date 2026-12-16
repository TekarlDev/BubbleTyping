import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: integer("created_at").notNull(),
});

export const oauthAccounts = sqliteTable(
  "oauth_accounts",
  {
    id: text("id").primaryKey(),
    provider: text("provider", { enum: ["github", "google"] }).notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("oauth_provider_account_idx").on(
      table.provider,
      table.providerAccountId
    ),
  ]
);

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const scores = sqliteTable(
  "scores",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mode: text("mode").notNull(),
    subMode: text("sub_mode").notNull(),
    language: text("language").notNull(),
    wpm: real("wpm").notNull(),
    rawWpm: real("raw_wpm").notNull(),
    accuracy: real("accuracy").notNull(),
    consistency: real("consistency").notNull(),
    arcadeScore: integer("arcade_score"),
    arcadeWave: integer("arcade_wave"),
    durationMs: integer("duration_ms").notNull(),
    seed: text("seed"),
    isDaily: integer("is_daily").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("scores_user_client_idx")
      .on(table.userId, table.clientId)
      .where(sql`${table.clientId} IS NOT NULL`),
    index("scores_leaderboard_idx").on(
      table.mode,
      table.subMode,
      table.language,
      table.createdAt
    ),
  ]
);

export const sharedResults = sqliteTable("shared_results", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
  mode: text("mode").notNull(),
  subMode: text("sub_mode").notNull(),
  language: text("language").notNull(),
  wpm: real("wpm").notNull(),
  rawWpm: real("raw_wpm").notNull(),
  accuracy: real("accuracy").notNull(),
  consistency: real("consistency").notNull(),
  arcadeScore: integer("arcade_score"),
  arcadeWave: integer("arcade_wave"),
  seed: text("seed"),
  createdAt: integer("created_at").notNull(),
});
