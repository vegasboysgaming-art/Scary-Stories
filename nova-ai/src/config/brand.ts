/**
 * The whole product reads its name from here. To rename it, set
 * NEXT_PUBLIC_APP_NAME and NEXT_PUBLIC_ASSISTANT_NAME (or change the
 * fallbacks below). The logo lives in src/components/logo.tsx.
 */
export const brand = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "NOVA AI",
  assistant: process.env.NEXT_PUBLIC_ASSISTANT_NAME || "Nova",
  tagline: "Everything you imagine, made.",
  description:
    "Chat, films, images, voices, music, code and research in one AI studio. Describe it, and make it real.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
};
