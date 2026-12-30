import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/home", "/chat", "/creations", "/community", "/plans", "/share/", "/sandbox", "/auth/"] },
    sitemap: new URL("/sitemap.xml", brand.url).href,
  };
}
