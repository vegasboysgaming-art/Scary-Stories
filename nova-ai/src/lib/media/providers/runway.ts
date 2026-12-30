import "server-only";
import RunwayML, { toFile } from "@runwayml/sdk";
import { byRole, extensionOf } from "../inputs";
import type { MediaAdapter, MediaInput, MediaRequest, MediaResult } from "../types";

const client = () => new RunwayML({ apiKey: process.env.RUNWAYML_API_SECRET, baseURL: process.env.RUNWAYML_BASE_URL || undefined, timeout: 60_000 });

const IMAGE_RATIOS: Record<string, string> = {
  "1:1": "1080:1080", "16:9": "1920:1080", "9:16": "1080:1920", "4:3": "1440:1080", "3:4": "1080:1440", "21:9": "2112:912",
};

const VIDEO_RATIOS: Record<string, Record<string, string>> = {
  "720p": { "16:9": "1280:720", "9:16": "720:1280" },
  "1080p": { "16:9": "1920:1080", "9:16": "1080:1920", "1:1": "1080:1080" },
  "4K": { "16:9": "3840:2160", "9:16": "2160:3840", "1:1": "2160:2160" },
};

export const runwayMedia: MediaAdapter = {
  async start(request: MediaRequest): Promise<MediaResult> {
    const runway = client();
    const upload = async (f: MediaInput) =>
      (await runway.uploads.createEphemeral({ file: await toFile(f.bytes, `input.${extensionOf(f.mime)}`, { type: f.mime }) })).uri;
    const images = await Promise.all(byRole(request, "image").map(upload));
    const { endpoint: model, prompt: promptText, task } = request;

    let id: string;
    if (task === "generate" || task === "edit") {
      const body = { model, promptText, ratio: IMAGE_RATIOS[request.aspect ?? ""] ?? "1080:1080", referenceImages: images.length ? images.map((uri) => ({ uri })) : undefined };
      ({ id } = await runway.textToImage.create(body as RunwayML.TextToImageCreateParams));
    } else {
      const ratio = VIDEO_RATIOS[request.resolution ?? "720p"]?.[request.aspect ?? "16:9"] ?? "1280:720";
      const common = { model, promptText, ratio, duration: request.duration, ...(model.startsWith("veo") ? { audio: request.sound ?? true } : {}) };
      if (task === "image_to_video") {
        const [end] = await Promise.all(byRole(request, "end").map(upload));
        const promptImage = [{ position: "first", uri: images[0] }, ...(end ? [{ position: "last", uri: end }] : [])];
        ({ id } = await runway.imageToVideo.create({ ...common, promptImage } as RunwayML.ImageToVideoCreateParams));
      } else {
        ({ id } = await runway.textToVideo.create(common as RunwayML.TextToVideoCreateParams));
      }
    }
    return { state: "running", job: { id } };
  },

  async poll({ id }) {
    const task = await client().tasks.retrieve(id);
    switch (task.status) {
      case "SUCCEEDED":
        // Runway sells credits at one US cent each.
        return { state: "done", output: { url: task.output[0] }, costUsd: task.cost.credits / 100 };
      case "FAILED":
        return {
          state: "failed",
          message: task.failureCode?.startsWith("SAFETY") ? "Runway's safety check declined this. Try a different description or image." : "Runway couldn't finish this one. Try again.",
        };
      case "CANCELLED":
        return { state: "failed", message: "This was cancelled at Runway." };
      case "RUNNING":
        return { state: "running", job: { id }, progress: task.progress };
      default:
        return { state: "running", job: { id } };
    }
  },
};
