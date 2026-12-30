import "server-only";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import program from "ffmpeg-static";
import { FRAME, overlap, starts, totalSeconds, type AudioItem, type Timeline } from "@/lib/timeline";

/** Everything here only ever passes numbers and our own file names to ffmpeg. Nothing a person typed reaches the command line. */
const FONTS = path.join(process.cwd(), "assets/fonts");

function ffmpeg(args: string[], cwd: string, timeout = 280_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(program as unknown as string, ["-hide_banner", "-nostdin", "-y", ...args], { cwd, stdio: ["ignore", "ignore", "pipe"], timeout });
    let log = "";
    child.stderr.on("data", (d) => (log = (log + d).slice(-20_000)));
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (code === 0) resolve(log);
      else {
        const lines = log.trim().split("\n").filter((l) => /error|invalid|no such|unable|fail/i.test(l));
        reject(new Error(signal ? "Rendering took too long" : `ffmpeg: ${(lines.length ? lines : [log.slice(-400)]).slice(0, 4).join(" | ")}`));
      }
    });
  });
}

/** Runs some work in a private folder that is always cleaned up. */
export async function workshop<T>(work: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(tmpdir(), "nova-"));
  try {
    return await work(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export interface Measured {
  duration: number | null;
  width: number | null;
  height: number | null;
  audio: boolean;
}

async function measureFile(file: string, dir: string): Promise<Measured> {
  // ffmpeg describes a file and then complains that no output was given, which is all that's needed here.
  const full = await new Promise<string>((resolve) => {
    const child = spawn(program as unknown as string, ["-hide_banner", "-nostdin", "-i", file], { cwd: dir, stdio: ["ignore", "ignore", "pipe"], timeout: 30_000 });
    let all = "";
    child.stderr.on("data", (d) => (all += d));
    child.on("close", () => resolve(all));
    child.on("error", () => resolve(""));
  });
  const time = /Duration: (\d+):(\d+):([\d.]+)/.exec(full);
  const size = /Video:.*?[ ,](\d{2,5})x(\d{2,5})/.exec(full);
  const turned = /rotation of -?90|displaymatrix: rotation of -?270/.test(full);
  const [width, height] = size ? [Number(size[1]), Number(size[2])] : [null, null];
  return {
    duration: time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : null,
    width: turned ? height : width, height: turned ? width : height, audio: /Audio:/.test(full),
  };
}

export const measure = (bytes: Uint8Array) =>
  workshop(async (dir) => {
    await writeFile(path.join(dir, "in"), bytes);
    return measureFile("in", dir);
  });

const n = (x: number) => String(Math.round(x * 1000) / 1000);
const H264 = ["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart"];
const AAC = ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2"];

// ─────────────────────────────── Sound tools ───────────────────────────────

export const VOICE_EFFECTS = ["robot", "radio", "cave", "giant", "tiny", "dream"] as const;
const EFFECTS: Record<string, string> = {
  robot: "aecho=0.8:0.7:12|24:0.5|0.35,acrusher=bits=9:mix=0.35:mode=log,highpass=f=120",
  radio: "highpass=f=380,lowpass=f=3200,acompressor=threshold=0.06:ratio=8:makeup=3",
  cave: "aecho=0.8:0.75:90|180|320:0.35|0.22|0.12",
  giant: "bass=g=8:f=110,aecho=0.8:0.6:45:0.25",
  tiny: "highpass=f=260,treble=g=5",
  dream: "aecho=0.8:0.8:60|140:0.4|0.3,lowpass=f=7000",
};

/** Moves a finished voice up or down and adds an effect, without changing how fast it speaks. */
export function voiceFilter(pitch = 0, effect = "") {
  return [pitch && `rubberband=pitch=${n(2 ** (pitch / 12))}:formant=preserved`, EFFECTS[effect]].filter(Boolean).join(",");
}

export interface SoundEdit {
  from?: number;
  to?: number;
  volume?: number;
  fadeIn?: number;
  fadeOut?: number;
  speed?: number;
  pitch?: number;
  effect?: string;
  denoise?: boolean;
  trimSilence?: boolean;
  level?: boolean;
}

export const editSound = (bytes: Uint8Array, edit: SoundEdit) =>
  workshop(async (dir) => {
    await writeFile(path.join(dir, "in"), bytes);
    const length = (await measureFile("in", dir)).duration ?? 0;
    const from = Math.min(edit.from ?? 0, length);
    const kept = Math.max(0.05, Math.min(edit.to ?? length, length) - from);
    const after = kept / (edit.speed ?? 1);
    const chain = [
      `atrim=${n(from)}:${n(from + kept)}`, "asetpts=PTS-STARTPTS",
      edit.denoise && "highpass=f=70,afftdn=nr=18:nf=-35:tn=1",
      edit.trimSilence && "silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.6:stop_threshold=-45dB",
      edit.speed && edit.speed !== 1 && `atempo=${n(edit.speed)}`,
      voiceFilter(edit.pitch, edit.effect),
      edit.volume !== undefined && edit.volume !== 1 && `volume=${n(edit.volume)}`,
      edit.level && "loudnorm=I=-16:TP=-1.5:LRA=11",
      edit.fadeIn && `afade=t=in:d=${n(edit.fadeIn)}`,
      edit.fadeOut && `afade=t=out:st=${n(Math.max(0, after - edit.fadeOut))}:d=${n(edit.fadeOut)}`,
    ].filter(Boolean);
    await ffmpeg(["-i", "in", "-vn", "-af", chain.join(","), "-c:a", "libmp3lame", "-b:a", "192k", "-ar", "44100", "out.mp3"], dir);
    return new Uint8Array(await readFile(path.join(dir, "out.mp3")));
  });

/** The sound of a video, as a WAV file. */
export const soundOf = (bytes: Uint8Array) =>
  workshop(async (dir) => {
    await writeFile(path.join(dir, "in"), bytes);
    await ffmpeg(["-i", "in", "-vn", "-ac", "1", "-ar", "44100", "out.wav"], dir);
    return new Uint8Array(await readFile(path.join(dir, "out.wav")));
  });

// ─────────────────────────────── Film pieces ───────────────────────────────

export interface Spoken {
  bytes: Uint8Array;
  at: number;
  tempo: number;
}

/**
 * Makes one shot ready for lip sync: the film's exact shape and frame rate, long enough for what is said in it,
 * with the on-screen dialogue as its sound.
 */
export const prepareShot = (video: Uint8Array, spoken: Spoken[], shape: { size: [number, number]; fps: number; seconds: number }) =>
  workshop(async (dir) => {
    await writeFile(path.join(dir, "video"), video);
    await Promise.all(spoken.map((s, i) => writeFile(path.join(dir, `line${i}`), s.bytes)));
    const real = (await measureFile("video", dir)).duration ?? shape.seconds;
    // Slow the picture slightly if the lines run over. Beyond that, hold the last frame.
    const slow = Math.min(1.25, Math.max(1, shape.seconds / real));
    const [w, h] = shape.size;
    const picture =
      `[0:v]setpts=(PTS-STARTPTS)*${n(slow)},scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},setsar=1,fps=${shape.fps},` +
      `tpad=stop_mode=clone:stop_duration=${n(shape.seconds)},trim=0:${n(shape.seconds)},setpts=PTS-STARTPTS[v]`;
    const lines = spoken.map((s, i) => `[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,atempo=${n(s.tempo)},adelay=${Math.round(s.at * 1000)}:all=1[a${i}]`);
    const bed = `anullsrc=r=48000:cl=stereo,atrim=0:${n(shape.seconds)}[bed]`;
    const mix = `[bed]${spoken.map((_, i) => `[a${i}]`).join("")}amix=inputs=${spoken.length + 1}:duration=first:normalize=0[a]`;
    await ffmpeg(
      ["-i", "video", ...spoken.flatMap((_, i) => ["-i", `line${i}`]), "-filter_complex", [picture, ...lines, bed, mix].join(";"),
        "-map", "[v]", "-map", "[a]", ...H264, "-crf", "16", ...AAC, "-t", n(shape.seconds), "out.mp4"],
      dir,
    );
    return new Uint8Array(await readFile(path.join(dir, "out.mp4")));
  });

/** Puts the finished sound onto the upscaled picture. The picture isn't compressed a second time. */
export const joinSound = (picture: Uint8Array, sound: Uint8Array) =>
  workshop(async (dir) => {
    await writeFile(path.join(dir, "picture"), picture);
    await writeFile(path.join(dir, "sound"), sound);
    await ffmpeg(["-i", "picture", "-i", "sound", "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", "-movflags", "+faststart", "-shortest", "out.mp4"], dir);
    return new Uint8Array(await readFile(path.join(dir, "out.mp4")));
  });

/** Changes a finished video's shape, size or frame rate. Never makes it larger than it is. */
export const reshape = (video: Uint8Array, to: { size: [number, number]; fps?: number; fit: "cover" | "contain" }) =>
  workshop(async (dir) => {
    await writeFile(path.join(dir, "in"), video);
    const [w, h] = to.size;
    const rate = to.fps ? `,fps=${to.fps}` : "";
    const filter =
      to.fit === "cover"
        ? `[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},setsar=1${rate}[v]`
        : `[0:v]split[a][b];[a]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=24,eq=brightness=-0.15[back];` +
          `[b]scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=lanczos[front];[back][front]overlay=(W-w)/2:(H-h)/2,setsar=1${rate}[v]`;
    await ffmpeg(["-i", "in", "-filter_complex", filter, "-map", "[v]", "-map", "0:a?", ...H264, "-crf", "19", ...AAC, "out.mp4"], dir);
    return new Uint8Array(await readFile(path.join(dir, "out.mp4")));
  });

// ─────────────────────────────── The renderer ───────────────────────────────

const LOOKS: Record<string, string> = {
  warm: "colorbalance=rm=0.06:gm=0.01:bm=-0.06:rh=0.04:bh=-0.04,eq=saturation=1.05",
  cool: "colorbalance=rm=-0.05:bm=0.06:bh=0.04,eq=contrast=1.04",
  mono: "hue=s=0,eq=contrast=1.08",
  film: "curves=preset=vintage,noise=alls=5:allf=t",
  vivid: "eq=saturation=1.28:contrast=1.06",
};
const XFADE: Record<string, string> = { dissolve: "fade", black: "fadeblack", slide: "slideleft", wipe: "wiperight" };

const assTime = (t: number) => {
  const c = Math.max(0, Math.round(t * 100));
  return `${Math.floor(c / 360_000)}:${String(Math.floor(c / 6000) % 60).padStart(2, "0")}:${String(Math.floor(c / 100) % 60).padStart(2, "0")}.${String(c % 100).padStart(2, "0")}`;
};

/** The words on screen, in the subtitle format ffmpeg draws. */
export function assFile(texts: Timeline["texts"], [w, h]: [number, number]) {
  const short = Math.min(w, h);
  const line = (t: Timeline["texts"][number]) => {
    const size = Math.round(short * { small: 0.045, medium: 0.062, large: 0.105 }[t.size]);
    const [r, g, b] = [1, 3, 5].map((i) => t.color.slice(i, i + 2));
    const style = `{\\an${{ top: 8, middle: 5, bottom: 2 }[t.place]}\\fs${size}\\1c&H${b}${g}${r}&${t.box ? `\\bord${Math.round(size * 0.28)}\\3c&H101010&\\3a&H50&\\shad0` : `\\bord${Math.max(1, Math.round(size * 0.07))}`}}`;
    // Backslashes and braces are the only characters with a meaning here.
    const words = t.text.replaceAll("\\", "/").replaceAll("{", "(").replaceAll("}", ")").replace(/\r?\n/g, "\\N");
    return `Dialogue: 0,${assTime(t.at)},${assTime(t.to)},Text,,0,0,0,,${style}${words}`;
  };
  const edge = Math.round(short * 0.08);
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Text,Inter,40,&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,-1,0,0,0,100,100,0,0,1,2,1,2,${edge},${edge},${Math.round(h * 0.07)},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${texts.map(line).join("\n")}
`;
}

/** Lays out every sound, ducks music under speech, and levels the result into [mix]. */
function mixTracks(audio: AudioItem[], o: { total: number; first: number; names: Map<string, string>; about: Map<string, Measured>; inputs: string[]; filters: string[]; clips: string[]; roomTone: boolean }) {
  const buses = { voice: [] as string[], music: [] as string[], sound: [] as string[] };
  audio.forEach((a, j) => {
    const k = o.first + j;
    const source = o.about.get(a.id)?.duration ?? a.to;
    const wanted = Math.min(a.loop ? o.total - a.at : (a.to - a.from) / a.tempo, o.total - a.at);
    if (wanted <= 0.02) {
      o.inputs.push("-f", "lavfi", "-t", "0.1", "-i", "anullsrc");
      return;
    }
    o.inputs.push(...(a.loop && source < wanted ? ["-stream_loop", "-1"] : []), "-ss", n(a.from), "-t", n(wanted * a.tempo), "-i", o.names.get(a.id)!);
    const fade = Math.min(a.fade, wanted / 2);
    o.filters.push(
      `[${k}:a]asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo${a.tempo === 1 ? "" : `,atempo=${n(a.tempo)}`},volume=${n(a.volume)}${fade ? `,afade=t=in:d=${n(fade)},afade=t=out:st=${n(wanted - fade)}:d=${n(fade)}` : ""},adelay=${Math.round(a.at * 1000)}:all=1[s${j}]`,
    );
    buses[a.track].push(`[s${j}]`);
  });

  const bus = (name: string, parts: string[], extra = "") => {
    o.filters.push(`anullsrc=r=48000:cl=stereo,atrim=0:${n(o.total)}[${name}0]`);
    o.filters.push(`[${name}0]${parts.join("")}amix=inputs=${parts.length + 1}:duration=first:normalize=0${extra}[${name}]`);
  };
  bus("speech", [...o.clips, ...buses.voice]);
  bus("effects", buses.sound);
  bus("song", buses.music);
  const loud = o.clips.length + buses.voice.length + buses.music.length + buses.sound.length > 0;
  // Music and background drop while someone is talking, so every word stays clear.
  o.filters.push("[speech]asplit=3[say][key1][key2]");
  o.filters.push("[song][key1]sidechaincompress=threshold=0.02:ratio=8:attack=40:release=500[under]");
  o.filters.push("[effects][key2]sidechaincompress=threshold=0.05:ratio=3:attack=30:release=300[around]");
  if (o.roomTone) o.filters.push(`anoisesrc=r=48000:color=brown:amplitude=0.012:seed=7,lowpass=f=600,aformat=channel_layouts=stereo,atrim=0:${n(o.total)}[room]`);
  o.filters.push(`[say][under][around]${o.roomTone ? "[room]" : ""}amix=inputs=${o.roomTone ? 4 : 3}:duration=first:normalize=0,alimiter=limit=0.89${loud ? ",loudnorm=I=-16:TP=-1.5:LRA=11" : ""},aresample=48000[mix]`);
}

async function unpack(files: Map<string, Uint8Array>, dir: string) {
  const names = new Map<string, string>();
  const about = new Map<string, Measured>();
  let i = 0;
  for (const [id, bytes] of files) {
    const name = `file${i++}`;
    names.set(id, name);
    await writeFile(path.join(dir, name), bytes);
    about.set(id, await measureFile(name, dir));
  }
  return { names, about };
}

/** Mixes recordings, music and effects into one MP3. */
export const mixSound = (audio: AudioItem[], files: Map<string, Uint8Array>) =>
  workshop(async (dir) => {
    const { names, about } = await unpack(files, dir);
    // Music that repeats never decides how long the recording is.
    const ends = audio.filter((a) => !a.loop).map((a) => a.at + (a.to - a.from) / a.tempo);
    const total = ends.length ? Math.max(...ends) + 0.4 : Math.max(...audio.map((a) => a.at + a.to - a.from));
    const inputs: string[] = [];
    const filters: string[] = [];
    mixTracks(audio, { total, first: 0, names, about, inputs, filters, clips: [], roomTone: false });
    await ffmpeg([...inputs, "-filter_complex", filters.join(";"), "-map", "[mix]", "-c:a", "libmp3lame", "-b:a", "192k", "-t", n(total), "out.mp3"], dir);
    return new Uint8Array(await readFile(path.join(dir, "out.mp3")));
  });

/** Renders a whole timeline to one MP4. `files` holds the bytes of every clip and sound by id. */
export const render = (t: Timeline, files: Map<string, Uint8Array>) =>
  workshop(async (dir) => {
    const { names, about } = await unpack(files, dir);
    const size = FRAME[t.aspect][t.height];
    const [w, h] = size;
    const at = starts(t.clips);
    const total = totalSeconds(t.clips);
    const inputs: string[] = [];
    const filters: string[] = [];
    const clipSound: string[] = [];

    t.clips.forEach((c, k) => {
      const seconds = Math.max(0.1, c.to - c.from);
      if (c.kind === "image") inputs.push("-loop", "1", "-t", n(seconds), "-i", names.get(c.id)!);
      else inputs.push("-ss", n(c.from), "-t", n(seconds), "-i", names.get(c.id)!);
      const fit =
        c.fit === "cover"
          ? `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}`
          : `scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2`;
      const look = LOOKS[c.look] ? `,${LOOKS[c.look]}` : "";
      filters.push(
        `[${k}:v]setpts=PTS-STARTPTS,${fit},setsar=1,fps=${t.fps}${look},format=yuv420p,tpad=stop_mode=clone:stop_duration=2,trim=0:${n(seconds)},setpts=PTS-STARTPTS,fps=${t.fps},settb=AVTB[v${k}]`,
      );
      if (c.kind === "video" && c.volume > 0 && about.get(c.id)?.audio) {
        const edge = Math.min(0.03, seconds / 4);
        filters.push(
          `[${k}:a]asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,volume=${n(c.volume)},afade=t=in:d=${n(edge)},afade=t=out:st=${n(seconds - edge)}:d=${n(edge)},adelay=${Math.round(at[k] * 1000)}:all=1[c${k}]`,
        );
        clipSound.push(`[c${k}]`);
      }
    });

    let picture = "[v0]";
    for (let k = 1; k < t.clips.length; k++) {
      const next = `[x${k}]`;
      const blend = overlap(t.clips, k - 1);
      filters.push(
        blend
          ? `${picture}[v${k}]xfade=transition=${XFADE[t.clips[k - 1].next]}:duration=${n(blend)}:offset=${n(at[k])},fps=${t.fps},settb=AVTB${next}`
          : `${picture}[v${k}]concat=n=2:v=1:a=0,fps=${t.fps},settb=AVTB${next}`,
      );
      picture = next;
    }
    if (t.texts.length) {
      await writeFile(path.join(dir, "text.ass"), assFile(t.texts, size));
      // The folder is ours; only characters with a meaning in filters need escaping.
      filters.push(`${picture}ass=text.ass:fontsdir=${FONTS.replace(/[\\:',[\];]/g, "\\$&")}[words]`);
      picture = "[words]";
    }

    mixTracks(t.audio, { total, first: t.clips.length, names, about, inputs, filters, clips: clipSound, roomTone: t.roomTone });

    await ffmpeg(
      [...inputs, "-filter_complex", filters.join(";"), "-map", picture, "-map", "[mix]", ...H264, "-crf", "18", ...AAC, "-t", n(total), "out.mp4"],
      dir,
    );
    return new Uint8Array(await readFile(path.join(dir, "out.mp4")));
  });

