import "server-only";
import { GenerateVideosOperation, GoogleGenAI } from "@google/genai";
import { byRole } from "../inputs";
import type { MediaAdapter, MediaRequest, MediaResult } from "../types";

const connect = () =>
  new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { timeout: 280_000, baseUrl: process.env.GOOGLE_GEMINI_BASE_URL || undefined },
  });

export const googleMedia: MediaAdapter = {
  async start(request: MediaRequest): Promise<MediaResult> {
    const client = connect();
    if (request.task === "text_to_video" || request.task === "image_to_video") {
      const image = (role: "image" | "end") => {
        const [f] = byRole(request, role);
        return f && { imageBytes: Buffer.from(f.bytes).toString("base64"), mimeType: f.mime };
      };
      const operation = await client.models.generateVideos({
        model: request.endpoint, prompt: request.prompt, image: image("image"),
        config: { numberOfVideos: 1, aspectRatio: request.aspect, resolution: request.resolution, durationSeconds: request.duration, lastFrame: image("end") },
      });
      if (!operation.name) return { state: "failed", message: "Google didn't accept this video. Try describing it differently." };
      return { state: "running", job: { name: operation.name } };
    }
    const result = await client.models.generateContent({
      model: request.endpoint,
      contents: [
        {
          role: "user",
          parts: [
            ...byRole(request, "image").map((f) => ({ inlineData: { mimeType: f.mime, data: Buffer.from(f.bytes).toString("base64") } })),
            { text: request.prompt },
          ],
        },
      ],
      config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: request.aspect, imageSize: request.resolution } },
    });
    const image = result.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
    if (!image) return { state: "failed", message: "Google declined to make this image. Try describing it differently." };
    return { state: "done", output: { bytes: Buffer.from(image, "base64") } };
  },

  async poll({ name }) {
    const operation = new GenerateVideosOperation();
    operation.name = name;
    const now = await connect().operations.getVideosOperation({ operation });
    if (!now.done) return { state: "running", job: { name } };
    const video = now.response?.generatedVideos?.[0]?.video;
    if (now.error || !video?.uri) return { state: "failed", message: "Google declined or couldn't finish this video. Try describing it differently." };
    // The file sits behind the same key.
    const file = await fetch(video.uri, { headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! }, signal: AbortSignal.timeout(120_000) });
    if (!file.ok) throw new Error(`Google's video download failed with ${file.status}`);
    return { state: "done", output: { bytes: new Uint8Array(await file.arrayBuffer()) } };
  },
};
