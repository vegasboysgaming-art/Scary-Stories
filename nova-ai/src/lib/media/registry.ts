import "server-only";
import type { Voice } from "@/lib/types";
import { elevenlabsMedia, elevenlabsVoices } from "./providers/elevenlabs";
import { falMedia } from "./providers/fal";
import { googleMedia } from "./providers/google";
import { higgsfieldMedia } from "./providers/higgsfield";
import { openaiMedia } from "./providers/openai";
import { runwayMedia } from "./providers/runway";
import type { MediaAdapter, MediaModel, MediaProvider } from "./types";

export const MEDIA_PROVIDERS: Record<MediaProvider, { label: string; envVar: string; keyUrl: string; does: string; adapter: MediaAdapter }> = {
  fal: { label: "fal", envVar: "FAL_KEY", keyUrl: "https://fal.ai/dashboard/keys", does: "Images, video, lip sync, upscaling, voice, sound effects, music", adapter: falMedia },
  runway: { label: "Runway", envVar: "RUNWAYML_API_SECRET", keyUrl: "https://dev.runwayml.com", does: "Video and images", adapter: runwayMedia },
  openai: { label: "OpenAI", envVar: "OPENAI_API_KEY", keyUrl: "https://platform.openai.com/api-keys", does: "Images, voice, transcripts (and chat)", adapter: openaiMedia },
  google: { label: "Google Gemini", envVar: "GEMINI_API_KEY", keyUrl: "https://aistudio.google.com/apikey", does: "Images, Veo video (and chat)", adapter: googleMedia },
  higgsfield: { label: "Higgsfield", envVar: "HIGGSFIELD_CREDENTIALS", keyUrl: "https://cloud.higgsfield.ai", does: "Cinematic video from pictures", adapter: higgsfieldMedia },
  elevenlabs: { label: "ElevenLabs", envVar: "ELEVENLABS_API_KEY", keyUrl: "https://elevenlabs.io/app/settings/api-keys", does: "Voice, transcripts, clean-up, music", adapter: elevenlabsMedia },
};

export const mediaReady = (provider: MediaProvider) => Boolean(process.env[MEDIA_PROVIDERS[provider].envVar]);

const OPENAI_VOICES = ["marin", "cedar", "alloy", "ash", "ballad", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer", "verse"];
const GEMINI_VOICES = ["Achird", "Algenib", "Aoede", "Charon", "Enceladus", "Fenrir", "Iapetus", "Kore", "Leda", "Puck", "Sulafat", "Umbriel", "Zephyr"];
const FAL_VOICES = [
  "Rachel", "Aria", "Sarah", "Laura", "Charlotte", "Alice", "Matilda", "Jessica", "Lily", "Roger", "Charlie", "George", "Callum", "River",
  "Liam", "Will", "Eric", "Chris", "Brian", "Daniel", "Bill",
];

export async function voicesFor(model: MediaModel): Promise<Voice[]> {
  if (model.provider === "elevenlabs") return elevenlabsVoices();
  const names = model.options.voices === "openai" ? OPENAI_VOICES : model.options.voices === "gemini" ? GEMINI_VOICES : FAL_VOICES;
  return names.map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1), detail: "" }));
}
