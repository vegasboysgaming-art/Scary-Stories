import "server-only";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import type { Voice } from "@/lib/types";
import { byRole } from "../inputs";
import type { MediaAdapter, MediaRequest, MediaResult } from "../types";

const client = () =>
  new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY, baseUrl: process.env.ELEVENLABS_BASE_URL || undefined, timeoutInSeconds: 280 });

const collect = async (stream: ReadableStream<Uint8Array>) => new Uint8Array(await new Response(stream as BodyInit).arrayBuffer());

export const elevenlabsMedia: MediaAdapter = {
  async start(request: MediaRequest): Promise<MediaResult> {
    const { endpoint: modelId, prompt, task } = request;
    const audio = byRole(request, "audio")[0];
    const file = audio && new Blob([audio.bytes as BlobPart], { type: audio.mime });
    if (task === "speech") {
      if (!request.voice) return { state: "failed", message: "Choose a voice first." };
      const stream = await client().textToSpeech.convert(request.voice, {
        text: prompt, modelId, outputFormat: "mp3_44100_128", voiceSettings: { speed: request.speed, ...(request.expressive ? { stability: 0.3 } : {}) },
      });
      return { state: "done", output: { bytes: await collect(stream) } };
    }
    if (task === "music") {
      const stream = await client().music.compose({
        prompt, modelId: modelId as "music_v2_5", musicLengthMs: request.duration ? request.duration * 1000 : undefined, forceInstrumental: request.instrumental,
      });
      return { state: "done", output: { bytes: await collect(stream) } };
    }
    if (task === "isolate") return { state: "done", output: { bytes: await collect(await client().audioIsolation.convert({ audio: file })) } };
    if (task === "transcribe") {
      const result = await client().speechToText.convert({ modelId, file, timestampsGranularity: "word" });
      if (!("words" in result)) return { state: "failed", message: "ElevenLabs returned no transcript. Try again." };
      return {
        state: "done",
        output: {
          text: result.text,
          words: result.words.filter((w) => w.type === "word").map((w) => ({ text: w.text, start: w.start ?? 0, end: w.end ?? w.start ?? 0 })),
        },
      };
    }
    throw new Error(`ElevenLabs can't do ${task}.`);
  },
};

/** Three takes on a new voice from a description. Nothing is kept until one is chosen. */
export async function designVoice(description: string, text: string) {
  const { previews } = await client().textToVoice.design({ voiceDescription: description, modelId: "eleven_ttv_v4", ...(text.length >= 100 ? { text } : { autoGenerateText: true }) });
  return previews.map((p) => ({ id: p.generatedVoiceId, audio: p.audioBase64, mime: p.mediaType }));
}

/** Keeps a designed voice for good. The id it returns always means exactly this voice. */
export async function keepVoice(generatedVoiceId: string, name: string, description: string) {
  const voice = await client().textToVoice.create({ voiceName: name, voiceDescription: description, generatedVoiceId, labels: { source: "nova" } });
  return voice.voiceId;
}

/** The voices in the site's ElevenLabs account. Cloned voices are left out: we can't check who agreed to them. */
export async function elevenlabsVoices(): Promise<Voice[]> {
  const { voices } = await client().voices.search({ pageSize: 100 });
  return voices
    // Voices people designed here belong to them alone.
    .filter((v) => v.category !== "cloned" && v.category !== "professional" && v.category !== "generated")
    .map((v) => ({
      id: v.voiceId,
      name: v.name ?? "Voice",
      detail: [v.labels?.gender, v.labels?.accent, v.labels?.age?.replaceAll("_", " "), v.labels?.descriptive].filter(Boolean).join(", "),
    }));
}
