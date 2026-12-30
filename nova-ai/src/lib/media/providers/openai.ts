import "server-only";
import OpenAI, { toFile } from "openai";
import { byRole, extensionOf } from "../inputs";
import type { MediaAdapter, MediaRequest, MediaResult } from "../types";

const SIZES: Record<string, string> = { "1:1": "1024x1024", "3:2": "1536x1024", "2:3": "1024x1536" };

export const openaiMedia: MediaAdapter = {
  async start(request: MediaRequest): Promise<MediaResult> {
    const client = new OpenAI({ timeout: 280_000, maxRetries: 1 });
    const { endpoint: model, prompt, task } = request;

    if (task === "speech") {
      const audio = await client.audio.speech.create({
        model, input: prompt, voice: request.voice || "marin", instructions: request.directions || undefined,
        speed: request.speed, response_format: "mp3",
      });
      return { state: "done", output: { bytes: new Uint8Array(await audio.arrayBuffer()) } };
    }
    if (task === "transcribe") {
      const [audio] = byRole(request, "audio");
      const result = await client.audio.transcriptions.create({
        model, file: await toFile(audio.bytes, `audio.${extensionOf(audio.mime)}`, { type: audio.mime }), response_format: "verbose_json",
      });
      return {
        state: "done",
        output: { text: result.text, words: result.segments?.map((s) => ({ text: s.text.trim(), start: s.start, end: s.end })) },
      };
    }

    const size = SIZES[request.aspect ?? ""] ?? "auto";
    const quality = request.resolution as "high" | undefined;
    const images = byRole(request, "image");
    const mask = byRole(request, "mask")[0];
    const result = images.length
      ? await client.images.edit({
          model, prompt, size, quality,
          image: await Promise.all(images.map((f, i) => toFile(f.bytes, `image-${i}.${extensionOf(f.mime)}`, { type: f.mime }))),
          mask: mask && (await toFile(mask.bytes, "mask.png", { type: "image/png" })),
        })
      : await client.images.generate({ model, prompt, size, quality });
    const image = result.data?.[0]?.b64_json;
    if (!image) return { state: "failed", message: "OpenAI returned no image. Try again." };
    return { state: "done", output: { bytes: Buffer.from(image, "base64") } };
  },
};
