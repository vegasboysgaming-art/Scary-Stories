import type { MediaModelOption, Pronunciation, Voice } from "./types";

/**
 * NOVA's own voice characters. Each one is a direction for a licensed stock voice: how it performs, how fast, and how
 * high or low. None of them copies a real person, and the young-sounding ones are adult stock voices, performed.
 */
export interface VoiceProfile {
  id: string;
  name: string;
  category: VoiceCategory;
  description: string;
  directions: string;
  /** The stock voice underneath, for each family of voices. */
  openai: string;
  eleven: string;
  speed: number;
  /** Semitones, applied after the voice is made. */
  pitch: number;
  effect: string;
  accent: string;
  age: string;
  rank: number;
}

export const VOICE_CATEGORIES = {
  young: "Young storytellers", male: "Adult male", female: "Adult female", older: "Older", deep: "Deep", high: "High", cartoon: "Cartoon",
  narrator: "Narrators", documentary: "Documentary", cinematic: "Cinematic", comedic: "Comedy", robotic: "Robotic", fantasy: "Fantasy",
  villain: "Villains", friendly: "Friendly", emotional: "Emotional",
} as const;
export type VoiceCategory = keyof typeof VOICE_CATEGORIES;

export const EMOTIONS = [
  "excited", "confused", "angry", "surprised", "nervous", "happy", "sad", "serious", "sarcastic", "dramatic", "whispering", "calm", "energetic",
] as const;

export const EFFECT_NAMES: Record<string, string> = { "": "None", robot: "Robot", radio: "Radio", cave: "Cave", giant: "Giant", tiny: "Tiny", dream: "Dream" };

export const VOICES: VoiceProfile[] = [
  { id: "pip", name: "Pip", category: "young", description: "Bright and curious, telling you about the best day ever", directions: "A fictional young storyteller: light, quick and full of wonder. Conversational, as if telling a friend what happened at school. Natural little pauses before the exciting bits.", openai: "shimmer", eleven: "Jessica", speed: 1.05, pitch: 2.2, effect: "", accent: "American", age: "Young", rank: 0 },
  { id: "juno", name: "Juno", category: "young", description: "A little shy, warms up as the story gets going", directions: "A fictional young storyteller: soft, honest and a bit shy. Simple phrasing, small breaths, voice lifting at surprises.", openai: "coral", eleven: "Laura", speed: 0.98, pitch: 2, effect: "", accent: "American", age: "Young", rank: 0 },
  { id: "milo", name: "Milo", category: "young", description: "Talks fast when it gets exciting", directions: "A fictional young storyteller, boyish: energetic, breathless when things go wrong, stressing the funny words.", openai: "fable", eleven: "Will", speed: 1.08, pitch: 3, effect: "", accent: "American", age: "Young", rank: 1 },
  { id: "wren", name: "Wren", category: "young", description: "Clear and calm, made for longer stories", directions: "A fictional young narrator: clear, steady and friendly. Easy to follow, with gentle emphasis and unhurried pauses.", openai: "nova", eleven: "Lily", speed: 0.97, pitch: 1.8, effect: "", accent: "British", age: "Young", rank: 1 },
  { id: "teo", name: "Teo", category: "young", description: "Deadpan, and funnier for it", directions: "A fictional young storyteller: matter-of-fact and dry, letting odd things land without explaining them.", openai: "ballad", eleven: "Liam", speed: 1, pitch: 3, effect: "", accent: "Neutral", age: "Young", rank: 2 },
  { id: "marcus", name: "Marcus", category: "male", description: "Relaxed and easy to trust", directions: "A grown man: relaxed, warm and natural, as in conversation.", openai: "cedar", eleven: "Brian", speed: 1, pitch: 0, effect: "", accent: "American", age: "Adult", rank: 0 },
  { id: "dev", name: "Dev", category: "male", description: "Quick-witted and upbeat", directions: "A man in his thirties: bright, quick and lightly amused.", openai: "ash", eleven: "Chris", speed: 1.04, pitch: 0, effect: "", accent: "American", age: "Adult", rank: 0 },
  { id: "callan", name: "Callan", category: "male", description: "Low-key with an edge", directions: "A man with a slightly rough voice: quiet, guarded, saying less than he knows.", openai: "echo", eleven: "Callum", speed: 0.98, pitch: -0.5, effect: "", accent: "Neutral", age: "Adult", rank: 1 },
  { id: "elena", name: "Elena", category: "female", description: "Warm, natural and close", directions: "A grown woman: warm, natural and close to the microphone, never announcing.", openai: "marin", eleven: "Sarah", speed: 1, pitch: 0, effect: "", accent: "American", age: "Adult", rank: 0 },
  { id: "maya", name: "Maya", category: "female", description: "Confident and clear", directions: "A woman in her thirties: confident, clear and lively.", openai: "coral", eleven: "Aria", speed: 1.02, pitch: 0, effect: "", accent: "American", age: "Adult", rank: 0 },
  { id: "freya", name: "Freya", category: "female", description: "Cool and composed", directions: "A composed woman: precise, calm and a little cool.", openai: "sage", eleven: "Alice", speed: 0.98, pitch: 0, effect: "", accent: "British", age: "Adult", rank: 1 },
  { id: "walter", name: "Walter", category: "older", description: "A grandfather with time to talk", directions: "An older man: gentle, a little gravelly, unhurried, amused by his own memories.", openai: "cedar", eleven: "Bill", speed: 0.92, pitch: -1, effect: "", accent: "American", age: "Older", rank: 0 },
  { id: "odette", name: "Odette", category: "older", description: "Sharp, kind and seen it all", directions: "An older woman: dry, kind and sure of herself, with a slight rasp.", openai: "sage", eleven: "Matilda", speed: 0.92, pitch: -1.2, effect: "", accent: "Neutral", age: "Older", rank: 1 },
  { id: "boone", name: "Boone", category: "deep", description: "Low and steady", directions: "A very deep male voice: slow, steady and resonant.", openai: "onyx", eleven: "Brian", speed: 0.95, pitch: -2, effect: "", accent: "American", age: "Adult", rank: 0 },
  { id: "magnus", name: "Magnus", category: "deep", description: "Deep, with weight behind it", directions: "A deep, commanding male voice: weighty, controlled, few words.", openai: "onyx", eleven: "Roger", speed: 0.92, pitch: -3, effect: "", accent: "Neutral", age: "Adult", rank: 1 },
  { id: "tilly", name: "Tilly", category: "high", description: "Small, bright and hopeful", directions: "A light, high voice: bright, hopeful and quick to laugh.", openai: "shimmer", eleven: "Laura", speed: 1.03, pitch: 3, effect: "", accent: "Neutral", age: "Adult", rank: 0 },
  { id: "fizz", name: "Fizz", category: "high", description: "All energy", directions: "A high, fizzy voice: fast, giddy, always about to burst out laughing.", openai: "nova", eleven: "Jessica", speed: 1.1, pitch: 4, effect: "", accent: "American", age: "Adult", rank: 1 },
  { id: "bop", name: "Bop", category: "cartoon", description: "Bouncy and silly", directions: "A cartoon character: bouncy, elastic and exaggerated, with big rises and falls.", openai: "fable", eleven: "Will", speed: 1.08, pitch: 4.5, effect: "", accent: "Neutral", age: "Any", rank: 0 },
  { id: "grub", name: "Grub", category: "cartoon", description: "Grumpy little creature", directions: "A cartoon grump: nasal, muttering and put-upon.", openai: "ash", eleven: "Callum", speed: 1, pitch: 3.5, effect: "tiny", accent: "Neutral", age: "Any", rank: 1 },
  { id: "harlan", name: "Harlan", category: "narrator", description: "The voice of a good audiobook", directions: "A narrator: even, warm and clear, giving each sentence room.", openai: "cedar", eleven: "George", speed: 0.97, pitch: 0, effect: "", accent: "British", age: "Adult", rank: 0 },
  { id: "iris", name: "Iris", category: "narrator", description: "Clear storytelling, lightly told", directions: "A narrator: clear and light, with quiet expression and clean endings.", openai: "marin", eleven: "Matilda", speed: 0.98, pitch: 0, effect: "", accent: "American", age: "Adult", rank: 0 },
  { id: "adrian", name: "Adrian", category: "documentary", description: "Measured and curious", directions: "A documentary narrator: measured, curious and precise, with wonder underneath.", openai: "ballad", eleven: "Daniel", speed: 0.95, pitch: 0, effect: "", accent: "British", age: "Adult", rank: 0 },
  { id: "ines", name: "Ines", category: "documentary", description: "Informed and human", directions: "A documentary narrator: informed, human and calm.", openai: "sage", eleven: "Alice", speed: 0.96, pitch: 0, effect: "", accent: "British", age: "Adult", rank: 1 },
  { id: "cole", name: "Cole", category: "cinematic", description: "Trailer weight, without the shouting", directions: "A film-trailer voice: low, close and tense, with long pauses.", openai: "onyx", eleven: "Brian", speed: 0.88, pitch: -1.5, effect: "", accent: "American", age: "Adult", rank: 1 },
  { id: "vesper", name: "Vesper", category: "cinematic", description: "Quiet and gripping", directions: "A cinematic female voice: hushed, gripping and slow, every word chosen.", openai: "verse", eleven: "Charlotte", speed: 0.9, pitch: -0.5, effect: "", accent: "Neutral", age: "Adult", rank: 1 },
  { id: "rudy", name: "Rudy", category: "comedic", description: "Timing first", directions: "A comic performer: playful, exaggerated reactions, perfect pauses before the punchline.", openai: "verse", eleven: "Charlie", speed: 1.05, pitch: 0.5, effect: "", accent: "Australian", age: "Adult", rank: 0 },
  { id: "dot", name: "Dot", category: "comedic", description: "Gleefully unimpressed", directions: "A comic performer: dry, gleeful and unimpressed.", openai: "coral", eleven: "Laura", speed: 1.04, pitch: 1, effect: "", accent: "American", age: "Adult", rank: 1 },
  { id: "unit7", name: "Unit 7", category: "robotic", description: "Polite machine", directions: "A polite machine: flat, exact, evenly spaced words.", openai: "alloy", eleven: "River", speed: 0.96, pitch: 0, effect: "robot", accent: "Neutral", age: "Any", rank: 0 },
  { id: "static", name: "Static", category: "robotic", description: "A voice over a bad radio", directions: "A clipped operator on an old radio: brief and level.", openai: "echo", eleven: "Eric", speed: 1, pitch: -0.5, effect: "radio", accent: "American", age: "Adult", rank: 1 },
  { id: "elowen", name: "Elowen", category: "fantasy", description: "Ancient, gentle and strange", directions: "An ancient forest spirit: airy, gentle and slightly otherworldly.", openai: "shimmer", eleven: "Lily", speed: 0.9, pitch: 0.8, effect: "dream", accent: "Neutral", age: "Any", rank: 1 },
  { id: "brakk", name: "Brakk", category: "fantasy", description: "A giant trying to be quiet", directions: "A kind giant: huge, slow and careful with words.", openai: "onyx", eleven: "Bill", speed: 0.86, pitch: -4.5, effect: "giant", accent: "Neutral", age: "Any", rank: 1 },
  { id: "silas", name: "Silas", category: "villain", description: "Smooth, and not your friend", directions: "An elegant villain: smooth, amused and threatening without raising his voice.", openai: "ballad", eleven: "George", speed: 0.92, pitch: -1.5, effect: "", accent: "British", age: "Adult", rank: 0 },
  { id: "morwen", name: "Morwen", category: "villain", description: "Sweet until she isn't", directions: "A villain: sweet on the surface, icy underneath, savouring each word.", openai: "sage", eleven: "Charlotte", speed: 0.9, pitch: -0.8, effect: "", accent: "Neutral", age: "Adult", rank: 1 },
  { id: "sunny", name: "Sunny", category: "friendly", description: "Like a favourite neighbour", directions: "A friendly voice: sunny, open and encouraging.", openai: "nova", eleven: "Jessica", speed: 1.02, pitch: 0, effect: "", accent: "American", age: "Adult", rank: 0 },
  { id: "theo", name: "Theo", category: "friendly", description: "Patient and kind", directions: "A friendly voice: patient, kind and easygoing.", openai: "alloy", eleven: "Eric", speed: 0.99, pitch: 0, effect: "", accent: "American", age: "Adult", rank: 0 },
  { id: "noor", name: "Noor", category: "emotional", description: "Feels every line", directions: "An emotional storyteller: tender, close to tears or laughter, honest breaths.", openai: "marin", eleven: "Sarah", speed: 0.94, pitch: 0, effect: "", accent: "Neutral", age: "Adult", rank: 1 },
  { id: "jonah", name: "Jonah", category: "emotional", description: "Quiet heartbreak", directions: "An emotional storyteller: quiet, restrained and raw, pausing before the hard parts.", openai: "verse", eleven: "Chris", speed: 0.92, pitch: -0.5, effect: "", accent: "American", age: "Adult", rank: 1 },
];

/** Everything that decides how a line sounds. Saved with a character, so it never drifts. */
export interface VoiceChoice {
  model: string;
  voice: string;
  voiceName: string;
  directions: string;
  emotion: string;
  speed: number;
  pitch: number;
  effect: string;
  pronunciations: Pronunciation[];
}

/** The closest Gemini voice to each OpenAI one. */
const GEMINI: Record<string, string> = {
  shimmer: "Leda", coral: "Aoede", nova: "Zephyr", marin: "Sulafat", sage: "Kore", fable: "Puck", ballad: "Iapetus", verse: "Umbriel", cedar: "Charon", ash: "Fenrir",
  echo: "Enceladus", onyx: "Algenib", alloy: "Achird",
};

/** The stock voice a profile uses with a given model. `live` is needed for accounts whose voices have their own ids. */
export function baseVoice(profile: VoiceProfile, model: MediaModelOption, live: Voice[] = []): string | null {
  if (model.options.voices === "openai") return profile.openai;
  if (model.options.voices === "gemini") return GEMINI[profile.openai];
  if (model.options.voices === "eleven_names") return profile.eleven;
  const wanted = profile.eleven.toLowerCase();
  return live.find((v) => v.name.toLowerCase().split(/[\s-]/)[0] === wanted)?.id ?? null;
}

export const fromProfile = (profile: VoiceProfile, model: MediaModelOption, voice: string): VoiceChoice => ({
  model: model.id, voice, voiceName: profile.name, directions: profile.directions, emotion: "", speed: profile.speed, pitch: profile.pitch,
  effect: profile.effect, pronunciations: [],
});

/** The words and settings actually sent. Emotions use what the model really takes: spoken directions, or audio tags. */
export function speechRequest(text: string, choice: VoiceChoice, model: MediaModelOption, emotion = choice.emotion) {
  let words = text;
  for (const { from, to } of choice.pronunciations) if (from) words = words.replace(new RegExp(`(?<![\\p{L}\\p{N}])${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu"), to);
  if (model.options.directions) {
    return { prompt: words, voice: choice.voice, speed: choice.speed, directions: [choice.directions, emotion && `For this line, sound ${emotion}.`].filter(Boolean).join(" ") };
  }
  return { prompt: model.options.tags && emotion ? `[${emotion}] ${words}` : words, voice: choice.voice, speed: choice.speed, expressive: Boolean(model.options.tags && emotion) };
}

/** Picks a different voice for each character, by category, so no two people in a story sound the same. */
export function castVoices(people: { key: string; category: string; about?: string }[], rank: number): Record<string, VoiceProfile> {
  const used = new Set<string>();
  const cast: Record<string, VoiceProfile> = {};
  for (const person of people) {
    const open = VOICES.filter((v) => v.rank <= rank && !used.has(v.id));
    const pool = open.length ? open : VOICES.filter((v) => v.rank <= rank);
    const near = NEAR[person.category as VoiceCategory] ?? [];
    const pick = pool.find((v) => v.category === person.category) ?? near.map((c) => pool.find((v) => v.category === c)).find(Boolean) ?? pool[0];
    used.add(pick.id);
    cast[person.key] = pick;
  }
  return cast;
}
const NEAR: Partial<Record<VoiceCategory, VoiceCategory[]>> = {
  young: ["high"], male: ["friendly", "deep"], female: ["friendly", "emotional"], older: ["narrator"], deep: ["male"], high: ["young"], cartoon: ["high", "comedic"],
  narrator: ["documentary"], documentary: ["narrator"], cinematic: ["narrator", "deep"], comedic: ["cartoon"], robotic: ["narrator"], fantasy: ["older", "deep"],
  villain: ["deep"], friendly: ["female"], emotional: ["female"],
};
