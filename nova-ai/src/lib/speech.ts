"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf } from "./api";

/* ── Reading aloud ── */

export function plainText(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, " Code example. ")
    .replace(/\$\$[\s\S]*?\$\$/g, " formula ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, "")
    .replace(/[*_~`#>|]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Browsers cut off long utterances, so speak a sentence or so at a time. */
export function speechChunks(text: string, max = 220) {
  const chunks: string[] = [];
  for (const sentence of text.match(/[^.!?\n]+[.!?]*\s*/g) ?? []) {
    const last = chunks.at(-1);
    if (last && last.length + sentence.length <= max) chunks[chunks.length - 1] += sentence;
    else for (let i = 0; i < sentence.length; i += max) chunks.push(sentence.slice(i, i + max));
  }
  return chunks.map((c) => c.trim()).filter(Boolean);
}

/** Women's voices that come with Windows, Apple, Android and Chrome, most natural first. */
const FEMALE_VOICES = [
  /\b(ava|jenny|aria|emma|sonia|libby|michelle|natasha|clara)\b.*\b(natural|online)\b/i,
  /\b(ava|zoe|allison|samantha|serena|susan|kate|karen|moira|tessa|fiona)\b.*\b(premium|enhanced)\b/i,
  /^google uk english female$/i,
  /^google us english$/i,
  /\b(ava|samantha|zoe|allison|serena|karen|moira|tessa|susan|kate|fiona|victoria)\b/i,
  /\b(zira|hazel|jenny|aria|sonia|libby|catherine|linda|heera)\b/i,
  /\bfemale\b/i,
];

type VoiceInfo = Pick<SpeechSynthesisVoice, "name" | "lang" | "voiceURI">;

/** Nova's voice unless someone picks another: the best woman's voice this device has for the person's language. */
export function novaVoice<V extends VoiceInfo>(voices: V[], language: string): V | undefined {
  const tag = (l: string) => l.replace("_", "-").toLowerCase();
  const wanted = tag(language);
  const base = wanted.split("-")[0];
  const spoken = voices
    .filter((v) => tag(v.lang).split("-")[0] === base)
    .sort((a, b) => Number(tag(b.lang) === wanted) - Number(tag(a.lang) === wanted));
  for (const pattern of FEMALE_VOICES) {
    const match = spoken.find((v) => pattern.test(v.name));
    if (match) return match;
  }
  return undefined;
}

let speakingId: string | null = null;
const listeners = new Set<() => void>();
const announce = (id: string | null) => {
  speakingId = id;
  for (const l of listeners) l();
};

export function stopSpeaking() {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  announce(null);
}

export function useSpeaker(voiceUri: string) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const update = () => setCurrent(speakingId);
    listeners.add(update);
    return () => void listeners.delete(update);
  }, []);
  const toggle = useCallback(
    (id: string, markdown: string) => {
      if (typeof speechSynthesis === "undefined") return false;
      const wasSpeaking = speakingId === id;
      stopSpeaking();
      if (wasSpeaking) return true;
      const chunks = speechChunks(plainText(markdown));
      if (!chunks.length) return true;
      const voices = speechSynthesis.getVoices();
      const voice = voices.find((v) => v.voiceURI === voiceUri) ?? novaVoice(voices, navigator.language || "en-US");
      announce(id);
      chunks.forEach((chunk, i) => {
        const utterance = new SpeechSynthesisUtterance(chunk);
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        }
        const finish = () => speakingId === id && announce(null);
        if (i === chunks.length - 1) utterance.onend = finish;
        utterance.onerror = finish;
        speechSynthesis.speak(utterance);
      });
      return true;
    },
    [voiceUri],
  );
  return { speakingId: current, toggle };
}

/* ── Dictation ── */

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

const browserRecognition = () => {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/**
 * Uses the browser's own speech recognition where it exists, and otherwise records
 * audio and has the server transcribe it (which needs an OpenAI key).
 */
export function useDictation(options: { serverFallback: boolean; onText: (text: string) => void; onError: (text: string) => void }) {
  const [state, setState] = useState<"idle" | "listening" | "transcribing">("idle");
  const [supported, setSupported] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    const canRecord = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices);
    // Only knowable in the browser, so it has to be set after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(Boolean(browserRecognition()) || (options.serverFallback && canRecord));
    return () => stopRef.current?.();
  }, [options.serverFallback]);

  const blocked = "Microphone access is blocked. Allow it in your browser's site settings.";

  const start = useCallback(async () => {
    const Recognizer = browserRecognition();
    if (Recognizer) {
      const recognition = new Recognizer();
      recognition.lang = navigator.language || "en-US";
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (e) => {
        latest.current.onText(Array.from(e.results, (r) => r[0].transcript).join(" ").replace(/\s+/g, " ").trim());
      };
      recognition.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") latest.current.onError(blocked);
        else if (e.error === "network") latest.current.onError("Voice input needs an internet connection.");
        else if (e.error === "audio-capture") latest.current.onError("No microphone was found.");
      };
      recognition.onend = () => {
        stopRef.current = null;
        setState("idle");
      };
      stopRef.current = () => recognition.stop();
      try {
        recognition.start();
        setState("listening");
      } catch (error) {
        latest.current.onError(messageOf(error));
      }
      return;
    }

    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      latest.current.onError(blocked);
      return;
    }
    const recorder = new MediaRecorder(media, { audioBitsPerSecond: 32_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.onstop = async () => {
      media.getTracks().forEach((t) => t.stop());
      stopRef.current = null;
      setState("transcribing");
      try {
        const type = recorder.mimeType || "audio/webm";
        const form = new FormData();
        form.append("audio", new File(parts, type.includes("mp4") ? "speech.mp4" : type.includes("ogg") ? "speech.ogg" : "speech.webm", { type }));
        const response = await fetch("/api/transcribe", { method: "POST", body: form });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        latest.current.onText(data.text);
      } catch (error) {
        latest.current.onError(messageOf(error));
      }
      setState("idle");
    };
    recorder.start();
    stopRef.current = () => recorder.state !== "inactive" && recorder.stop();
    setState("listening");
  }, []);

  const stop = useCallback(() => stopRef.current?.(), []);
  return { state, supported, start, stop };
}
