import "server-only";
import { createFalClient } from "@fal-ai/client";
import { byRole } from "../inputs";
import type { MediaAdapter, MediaInput, MediaOutput, MediaRequest, MediaResult } from "../types";

function client() {
  // Only the tests set this, to reach a stand-in for fal.
  const test = process.env.FAL_TEST_URL;
  return createFalClient({
    credentials: process.env.FAL_KEY,
    fetch: test
      ? (url, init) => {
          const real = new URL(String(url));
          return /\.(fal\.run|fal\.ai)$/.test(real.hostname) ? fetch(`${test}${real.pathname}${real.search}`, init) : fetch(url, init);
        }
      : undefined,
  });
}

const IMAGE_SIZES: Record<string, string> = {
  "1:1": "square_hd", "16:9": "landscape_16_9", "9:16": "portrait_16_9", "4:3": "landscape_4_3", "3:4": "portrait_4_3",
};

/** Each endpoint names things its own way. The shapes come from the types in fal's own client. */
export function falInput(r: MediaRequest, urls: Record<MediaInput["role"], string[]>): Record<string, unknown> {
  const { endpoint: e, prompt } = r;
  const image_url = urls.image[0];
  switch (r.task) {
    case "generate":
    case "edit": {
      const images = urls.image.length ? { image_urls: urls.image } : {};
      if (e.startsWith("google/nano-banana")) return { prompt, aspect_ratio: r.aspect ?? "auto", resolution: r.resolution, num_images: 1, ...images };
      const size = IMAGE_SIZES[r.aspect ?? ""];
      return { prompt, ...(size ? { image_size: size } : {}), ...images };
    }
    case "remove_background":
      return { image_url, output_format: "png", refine_foreground: true };
    case "erase":
      return { image_url, mask_url: urls.mask[0], model: "best_quality" };
    case "erase_prompt":
      return { image_url, prompt, mode: "premium" };
    case "upscale":
      return { image_url, upscale_factor: r.resolution === "4x" ? 4 : 2 };
    case "enhance":
      return { image_url, model: "Recover 3" };
    case "text_to_video":
    case "image_to_video":
    case "reference_to_video": {
      const seedance = e.startsWith("bytedance/");
      return {
        prompt,
        resolution: r.resolution,
        duration: seedance ? (r.duration ? String(r.duration) : "auto") : r.duration,
        // Kling takes the shape from the picture when it animates one.
        ...(seedance || r.task !== "image_to_video" ? { aspect_ratio: r.aspect } : {}),
        ...(seedance ? { generate_audio: r.sound ?? true } : {}),
        ...(r.task === "image_to_video" ? { [seedance ? "image_url" : "start_image_url"]: image_url, end_image_url: urls.end[0] } : {}),
        ...(r.task === "reference_to_video" ? { image_urls: urls.image } : {}),
      };
    }
    case "edit_video":
      return { prompt, video_url: urls.video[0], ...(urls.image.length ? { image_urls: urls.image } : {}) };
    case "motion":
      return { image_url, video_url: urls.video[0], character_orientation: "video", prompt: prompt || undefined };
    case "upscale_video":
      return { video_url: urls.video[0], upscale_factor: r.factor ?? 2, H264_output: true, ...(r.fps ? { target_fps: r.fps } : {}) };
    case "lipsync":
      return {
        video_url: urls.video[0], audio_url: urls.audio[0],
        // The recording is made exactly as long as the shot, so this only covers a stray frame.
        ...(e.includes("sync-lipsync") ? { sync_mode: "cut_off" } : {}),
        ...(e.endsWith("sync-lipsync/v3") && r.group ? { options: { active_speaker_detection: { auto_detect: true } } } : {}),
      };
    case "remove_video_background":
      return { video_url: urls.video[0], output_codec: "vp9" };
    case "speech":
      if (e.startsWith("google/")) return { prompt, voice: r.voice || "Sulafat", style_instructions: r.directions };
      return { text: prompt, voice: r.voice || "Rachel", ...(r.expressive ? { stability: 0.3 } : {}) };
    case "transcribe":
      return { audio_url: urls.audio[0] };
    case "isolate":
      return { audio_url: urls.audio[0] };
    case "sound_effect":
      return { text: prompt, duration_seconds: r.duration };
    case "music":
      return e.startsWith("minimax/")
        ? { prompt, lyrics: r.lyrics, duration: r.duration }
        : { prompt, music_length_ms: r.duration ? r.duration * 1000 : undefined, force_instrumental: r.instrumental };
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function falOutput(data: any): MediaOutput | null {
  if (Array.isArray(data?.words)) {
    return {
      text: data.text,
      words: data.words.filter((w: any) => w.type === "word").map((w: any) => ({ text: w.text, start: w.start ?? 0, end: w.end ?? w.start ?? 0 })),
    };
  }
  const video = Array.isArray(data?.video) ? data.video[0] : data?.video;
  const url = video?.url ?? data?.images?.[0]?.url ?? data?.image?.url ?? data?.audio?.url;
  return url ? { url } : null;
}

export const falMedia: MediaAdapter = {
  async start(request: MediaRequest): Promise<MediaResult> {
    const fal = client();
    const urls = { image: [], end: [], mask: [], video: [], audio: [] } as Record<MediaInput["role"], string[]>;
    for (const role of Object.keys(urls) as MediaInput["role"][]) {
      urls[role] = await Promise.all(byRole(request, role).map((f) => fal.storage.upload(new Blob([f.bytes as BlobPart], { type: f.mime }))));
    }
    const { request_id } = await fal.queue.submit(request.endpoint, { input: falInput(request, urls) as any });
    return { state: "running", job: { id: request_id, endpoint: request.endpoint } };
  },

  async poll({ id, endpoint }) {
    const fal = client();
    const status = await fal.queue.status(endpoint, { requestId: id });
    if (status.status !== "COMPLETED") return { state: "running", job: { id, endpoint } };
    try {
      const { data } = await fal.queue.result(endpoint, { requestId: id });
      const output = falOutput(data);
      return output ? { state: "done", output } : { state: "failed", message: "The provider returned nothing. Try again." };
    } catch (error) {
      // Once a job is complete, an error here is the job's own outcome, unless fal itself is down.
      const { status: code = 0, body } = error as { status?: number; body?: unknown };
      if (code < 400 || code === 429 || code >= 502) throw error;
      const declined = /content_policy|nsfw|safety|flagged/i.test(JSON.stringify(body ?? ""));
      return {
        state: "failed",
        message: declined ? "The provider's safety check declined this. Try a different description or image." : "The provider couldn't finish this one. Try different settings or another model.",
      };
    }
  },
};
