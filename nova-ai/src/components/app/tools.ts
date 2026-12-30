import { AudioLines, Clapperboard, Code2, FileText, FolderHeart, House, Image as ImageIcon, MessageCircle, Music, Settings, Telescope, Users } from "lucide-react";

/** Every place in the app, in the order the navigation shows them. `id` matches the switch in Admin → Settings. */
export const TOOLS = [
  { href: "/home", label: "Home", icon: House, words: "start dashboard" },
  { href: "/chat", label: "AI Chat", icon: MessageCircle, words: "ask assistant conversation" },
  { href: "/image", label: "AI Image Studio", short: "Image", icon: ImageIcon, id: "image", words: "picture photo draw edit upscale background eraser" },
  { href: "/video", label: "AI Video Studio", short: "Video", icon: Clapperboard, id: "video", words: "film movie storyboard clip timeline editor subtitles lip sync shorts reels" },
  { href: "/audio", label: "AI Audio Studio", short: "Audio", icon: AudioLines, id: "audio", words: "voice narrator character voiceover transcribe text to speech sound effects clean" },
  { href: "/music", label: "AI Music Studio", short: "Music", icon: Music, id: "music", words: "song instrumental soundtrack" },
  { href: "/code", label: "AI Coding", short: "Coding", icon: Code2, id: "code", words: "program roblox luau website debug" },
  { href: "/research", label: "AI Research", short: "Research", icon: Telescope, id: "research", words: "web sources fact check compare citations" },
  { href: "/documents", label: "AI Documents", short: "Documents", icon: FileText, id: "documents", words: "write word spreadsheet presentation pdf report" },
  { href: "/creations", label: "My Creations", icon: FolderHeart, words: "library files folders downloads" },
  { href: "/community", label: "Community", icon: Users, id: "community", words: "share posts follow trending" },
] as { href: string; label: string; short?: string; icon: typeof Settings; id?: string; words: string }[];
export const SettingsIcon = Settings;
