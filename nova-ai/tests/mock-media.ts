/**
 * TEST ONLY. Stands in for fal, OpenAI's media endpoints and ElevenLabs. It makes real (if dull) pictures, video and sound
 * with ffmpeg, and checks every fal request against the field names and values in fal's own client, so a request the real
 * service would refuse is refused here too.
 */
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import ffmpegPath from "ffmpeg-static";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;
const run = promisify(execFile);
export const mediaRequests: { path: string; body: Json }[] = [];

// ── What fal accepts, read from its client's types ──
const types = readFileSync(path.join(process.cwd(), "node_modules/@fal-ai/client/src/types/endpoints.d.ts"), "utf8");
const map = types.slice(types.indexOf("EndpointTypeMap = {"));
interface Rule { optional: boolean; literals: string[] | null }
const known = new Map<string, Record<string, Rule>>();
export function rulesFor(endpoint: string): Record<string, Rule> {
  if (known.has(endpoint)) return known.get(endpoint)!;
  const at = map.indexOf(`"${endpoint}": {`);
  if (at < 0) throw new Error(`fal has no endpoint ${endpoint}`);
  let name = /input: (\w+)/.exec(map.slice(at, at + 400))![1];
  for (let i = 0; i < 6; i++) {
    const alias = new RegExp(`export type ${name} = (\\w+);`).exec(types);
    if (!alias) break;
    name = alias[1];
  }
  const from = types.indexOf(`export type ${name} = {`);
  if (from < 0) throw new Error(`fal has no type ${name}`);
  const block = types.slice(from, types.indexOf("\n};", from)).replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Record<string, Rule> = {};
  for (const m of block.matchAll(/^\s{4}(\w+)(\??):\s*([\s\S]*?);\s*$/gm)) {
    const parts = m[3].split("|").map((x) => x.trim()).filter(Boolean);
    rules[m[1]] = { optional: Boolean(m[2]), literals: parts.length && parts.every((x) => /^".*"$/.test(x)) ? parts.map((x) => x.slice(1, -1)) : null };
  }
  known.set(endpoint, rules);
  return rules;
}
export function checkFal(endpoint: string, input: Json) {
  const rules = rulesFor(endpoint);
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) continue;
    if (!rules[k]) return `${endpoint}: unexpected field ${k}`;
    if (rules[k].literals && !rules[k].literals!.includes(String(v))) return `${endpoint}: ${k} can't be ${JSON.stringify(v)}`;
  }
  for (const [k, r] of Object.entries(rules)) if (!r.optional && (input[k] === undefined || input[k] === "")) return `${endpoint}: ${k} is required`;
  return null;
}

// ── Making things ──
const files = new Map<string, { bytes: Buffer; type: string }>();
let count = 0;
async function ff(args: string[], ext: string, inputs: Record<string, Buffer> = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), "mock-"));
  for (const [name, bytes] of Object.entries(inputs)) await writeFile(path.join(dir, name), bytes);
  await run(ffmpegPath as unknown as string, ["-y", "-loglevel", "error", "-threads", "2", ...args, `out.${ext}`], { cwd: dir });
  return readFile(path.join(dir, `out.${ext}`));
}
const keep = (bytes: Buffer, type: string) => {
  const id = `f${++count}`;
  files.set(id, { bytes, type });
  return `${base}/files/${id}`;
};
const COLOURS = ["0x3b4cca", "0xb06bff", "0x1f7a8c", "0xc1666b", "0x5b8e7d", "0xd4a24e"];
const picture = (w: number, h: number) =>
  ff(["-f", "lavfi", "-i", `gradients=s=${w}x${h}:c0=${COLOURS[count % 6]}:c1=${COLOURS[(count + 2) % 6]}:x0=0:y0=0:x1=${w}:y1=${h}:d=1:r=1`, "-frames:v", "1"], "png");
const clip = (w: number, h: number, seconds: number) =>
  ff(["-f", "lavfi", "-i", `gradients=s=${w}x${h}:c0=${COLOURS[count % 6]}:c1=${COLOURS[(count + 3) % 6]}:speed=0.05:d=${seconds}:r=24`, "-pix_fmt", "yuv420p", "-preset", "ultrafast"], "mp4");
const tone = (seconds: number, hz: number) => ff(["-f", "lavfi", "-i", `sine=f=${hz}:d=${seconds},tremolo=f=5:d=0.7,volume=0.5`, "-b:a", "96k"], "mp3");
const spoken = (text: string) => tone(Math.max(0.8, text.split(/\s+/).length / 2.7), 170 + ((text.length * 13) % 160));

const load = async (url: string) => files.get(url.split("/files/")[1])!.bytes;
const SIZES: Record<string, [number, number]> = { "16:9": [16, 9], "9:16": [9, 16], "1:1": [1, 1], "4:3": [4, 3], "3:4": [3, 4], "3:2": [3, 2], "2:3": [2, 3], "21:9": [21, 9] };
const sizeOf = (aspect: string | undefined, short: number): [number, number] => {
  const [a, b] = SIZES[aspect ?? "16:9"] ?? [16, 9];
  const k = short / Math.min(a, b);
  return [Math.round((a * k) / 2) * 2, Math.round((b * k) / 2) * 2];
};
const flaky = new Map<string, number>();

async function make(endpoint: string, i: Json): Promise<Json> {
  const said = String(i.prompt ?? i.text ?? "");
  // Lets a test ask for a failure, always or just the first time.
  if (/always fails/.test(said)) throw Object.assign(new Error("failed"), { status: 500, final: true });
  if (/fails once/.test(said) && !flaky.has(said)) {
    flaky.set(said, 1);
    throw Object.assign(new Error("failed"), { status: 422 });
  }
  if (/trip the safety/.test(said)) throw Object.assign(new Error("content_policy_violation"), { status: 422 });
  if (/video\/precision/.test(endpoint)) {
    const video = await load(i.video_url);
    return { video: { url: keep(await ff(["-i", "in", "-vf", `scale=trunc(iw*${i.upscale_factor}/2)*2:trunc(ih*${i.upscale_factor}/2)*2:flags=fast_bilinear${i.target_fps ? `,fps=${i.target_fps}` : ""}`, "-preset", "ultrafast", "-crf", "35", "-pix_fmt", "yuv420p"], "mp4", { in: video }), "video/mp4") } };
  }
  if (/lipsync/.test(endpoint)) {
    const [video, audio] = await Promise.all([load(i.video_url), load(i.audio_url)]);
    return { video: { url: keep(await ff(["-i", "v", "-i", "a", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-shortest"], "mp4", { v: video, a: audio }), "video/mp4") } };
  }
  if (/sound-effects/.test(endpoint)) return { audio: { url: keep(await tone(i.duration_seconds ?? 3, 90), "audio/mpeg") } };
  if (/music/.test(endpoint)) return { audio: { url: keep(await tone((i.music_length_ms ?? 10_000) / 1000, 262), "audio/mpeg") } };
  if (/tts/.test(endpoint)) return { audio: { url: keep(await spoken(i.text ?? i.prompt), "audio/mpeg") } };
  if (/speech-to-text/.test(endpoint)) return { text: "This is a transcript.", words: "This is a transcript.".split(" ").map((text, k) => ({ text, type: "word", start: k * 0.4, end: k * 0.4 + 0.3 })) };
  if (/audio-isolation/.test(endpoint)) return { audio: { url: keep(await load(i.audio_url), "audio/mpeg") } };
  if (/video|motion/.test(endpoint)) {
    const [w, h] = sizeOf(i.aspect_ratio, Number(/\d+/.exec(i.resolution ?? "720")![0]));
    return { video: { url: keep(await clip(w, h, Number(i.duration) || 5), "video/mp4") } };
  }
  const shapes: Record<string, string> = { square_hd: "1:1", landscape_16_9: "16:9", portrait_16_9: "9:16", landscape_4_3: "4:3", portrait_4_3: "3:4" };
  const [w, h] = sizeOf(i.aspect_ratio && i.aspect_ratio !== "auto" ? i.aspect_ratio : (shapes[i.image_size] ?? "1:1"), i.upscale_factor ? 1024 : 640);
  const image = { url: keep(await picture(w, h), "image/png") };
  return { images: [image], image };
}

const jobs = new Map<string, { done: Promise<void>; finished: boolean; result?: Json; error?: { status: number; detail: Json } }>();
let base = "";

export const mediaMock = createServer(async (req, res) => {
  const url = new URL(req.url!, base);
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks);
  const json = (status: number, body: Json) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const body = String(req.headers["content-type"]).includes("json") && raw.length ? JSON.parse(raw.toString()) : null;
  if (url.pathname.startsWith("/files/")) {
    const id = url.pathname.split("/")[2];
    if (req.method === "PUT") {
      files.set(id, { bytes: raw, type: String(req.headers["content-type"]) });
      return json(200, {});
    }
    const f = files.get(id);
    if (!f) return json(404, {});
    res.writeHead(200, { "Content-Type": f.type, "Content-Length": f.bytes.length });
    return void res.end(f.bytes);
  }
  mediaRequests.push({ path: url.pathname, body });
  if (url.pathname === "/requests") return json(200, mediaRequests.slice(-400));
  try {
    // OpenAI
    if (url.pathname.startsWith("/v1/audio/speech")) {
      const audio = await spoken(body.input);
      res.writeHead(200, { "Content-Type": "audio/mpeg" });
      return void res.end(audio);
    }
    if (url.pathname.startsWith("/v1/audio/transcriptions")) return json(200, { text: "This is a transcript.", language: "english", duration: 2, segments: [{ id: 0, start: 0, end: 2, text: " This is a transcript." }] });
    if (url.pathname.startsWith("/v1/images/")) return json(200, { created: 1, data: [{ b64_json: (await picture(1024, 1024)).toString("base64") }] });
    // ElevenLabs
    if (url.pathname === "/v2/voices") {
      const names = ["Jessica", "Laura", "Will", "Lily", "Liam", "Brian", "Chris", "Callum", "Sarah", "Aria", "Alice", "Bill", "Matilda", "Roger", "George", "Daniel", "Charlotte", "Charlie", "River", "Eric"];
      return json(200, { voices: [...names.map((n) => ({ voice_id: `el-${n.toLowerCase()}`, name: `${n} - Test`, category: "premade", labels: { gender: "neutral" } })), { voice_id: "el-clone", name: "Someone's clone", category: "cloned", labels: {} }], has_more: false, total_count: names.length + 1 });
    }
    if (url.pathname.startsWith("/v1/text-to-speech/")) {
      const audio = await spoken(body.text);
      res.writeHead(200, { "Content-Type": "audio/mpeg" });
      return void res.end(audio);
    }
    if (url.pathname === "/v1/music") {
      const audio = await tone((body.music_length_ms ?? 10_000) / 1000, 262);
      res.writeHead(200, { "Content-Type": "audio/mpeg" });
      return void res.end(audio);
    }
    if (url.pathname === "/v1/audio-isolation") {
      const audio = await tone(2, 200);
      res.writeHead(200, { "Content-Type": "audio/mpeg" });
      return void res.end(audio);
    }
    if (url.pathname === "/v1/speech-to-text") return json(200, { language_code: "en", language_probability: 1, text: "This is a transcript.", words: "This is a transcript.".split(" ").map((text, k) => ({ text, type: "word", start: k * 0.4, end: k * 0.4 + 0.3, logprob: 0 })) });
    if (url.pathname === "/v1/text-to-voice/design") {
      const audio = (await spoken("A short sample of a brand new voice for you")).toString("base64");
      return json(200, { text: body.text ?? "Sample", previews: [1, 2, 3].map((k) => ({ audio_base_64: audio, generated_voice_id: `gen-${++count}-${k}`, media_type: "audio/mpeg", duration_secs: 3, language: "en" })) });
    }
    if (url.pathname === "/v1/text-to-voice") return json(200, { voice_id: `designed-${body.generated_voice_id}`, name: body.voice_name, category: "generated", labels: {} });
    // fal
    if (url.pathname === "/storage/upload/initiate") {
      const id = `u${++count}`;
      return json(200, { upload_url: `${base}/files/${id}`, file_url: `${base}/files/${id}` });
    }
    const asked = /^\/(.+?)\/requests\/([^/]+)(\/status)?$/.exec(url.pathname);
    if (asked) {
      const job = jobs.get(asked[2]);
      if (!job) return json(404, { detail: "no such request" });
      if (asked[3]) return json(job.finished ? 200 : 202, { status: job.finished ? "COMPLETED" : "IN_PROGRESS", request_id: asked[2], logs: [] });
      return job.error ? json(job.error.status, { detail: job.error.detail }) : json(200, job.result);
    }
    if (req.method === "POST") {
      const endpoint = url.pathname.slice(1);
      const problem = checkFal(endpoint, body);
      if (problem) {
        console.error("[mock-media]", problem);
        return json(422, { detail: [{ msg: problem }] });
      }
      const id = `job${++count}`;
      const job: Json = { finished: false };
      job.done = make(endpoint, body).then((r) => (job.result = r), (e) => (job.error = { status: e.status ?? 422, detail: e.message })).then(() => (job.finished = true));
      jobs.set(id, job);
      return json(200, { request_id: id, status: "IN_QUEUE", response_url: "", status_url: "", cancel_url: "", queue_position: 0 });
    }
    json(404, { detail: "unknown" });
  } catch (error) {
    console.error("[mock-media]", url.pathname, error);
    json(500, { detail: String(error) });
  }
});

export async function startMedia(port = 0) {
  await new Promise<void>((r) => mediaMock.listen(port, "127.0.0.1", r));
  base = `http://127.0.0.1:${(mediaMock.address() as { port: number }).port}`;
  return base;
}
if (process.argv[2]) void startMedia(Number(process.argv[2]));
