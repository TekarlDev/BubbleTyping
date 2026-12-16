"use client";

import { useCallback, useEffect, useRef } from "react";
import { clearSyncItem, getSyncQueue } from "@/lib/storage/db";
import type { AuthMeResponse } from "@/types/api";

const MAX_BATCH_SIZE = 25;

export function SyncProvider() {
  const isSyncingRef = useRef(false);

  const flushSyncQueue = useCallback(async () => {
    if (isSyncingRef.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    isSyncingRef.current = true;
    try {
      const authRes = await fetch("/api/auth/me", { cache: "no-store" });
      if (!authRes.ok) return;
      const authData = (await authRes.json()) as AuthMeResponse;
      if (!authData.user) return;

      const queue = await getSyncQueue();
      if (queue.length === 0) return;

      for (let i = 0; i < queue.length; i += MAX_BATCH_SIZE) {
        const chunk = queue.slice(i, i + MAX_BATCH_SIZE);
        const res = await fetch("/api/scores", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scores: chunk.map((item) => item.payload),
          }),
        });

        if (res.ok) {
          for (const item of chunk) {
            await clearSyncItem(item.id);
          }
        } else {
          break;
        }
      }
    } catch {
      // Offline or transient network failure; keep items queued
    } finally {
      isSyncingRef.current = false;
    }
  }, []);

  useEffect(() => {
    void flushSyncQueue();

    const handleOnline = () => {
      void flushSyncQueue();
    };
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [flushSyncQueue]);

  return null;
}
