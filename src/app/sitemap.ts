import type { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/env";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getAppUrl().origin;
  const routes = [
    "",
    "/arcade",
    "/leaderboard",
    "/dashboard",
    "/impressum",
    "/datenschutz",
  ];
  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    changeFrequency: route === "" || route === "/leaderboard" ? "daily" : "weekly",
    priority: route === "" ? 1 : route === "/arcade" || route === "/leaderboard" ? 0.8 : 0.5,
  }));
}
