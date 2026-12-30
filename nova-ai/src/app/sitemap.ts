import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/signup", "/login", "/privacy", "/terms"].map((path) => ({ url: new URL(path, brand.url).href, changeFrequency: "monthly", priority: path === "/" ? 1 : 0.4 }));
}
