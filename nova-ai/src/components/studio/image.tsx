"use client";

import clsx from "clsx";
import { ImagePlus, Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { mediaUrl, useCreation, useCreations, useGenerate, useUpload } from "@/lib/creations";
import type { Creation, MediaTask } from "@/lib/types";
import { useApp, useAppStore } from "@/store/app";
import { AssetPicker, chip, Choices, costFor, Empty, FileSlot, GenerateButton, ImprovePrompt, ModelPicker, NotSetUp, Tabs, useMediaSettings, useTask } from "./controls";
import { CreationDialog, Mosaic } from "./media";

/** Real additions to the prompt, shown to the person as plain names. */
const STYLES: Record<string, string> = {
  "No style": "", Photograph: "natural photograph, real lens, true-to-life light and texture", Cinematic: "cinematic film still, motivated light, shallow depth of field, subtle grain",
  Illustration: "editorial illustration, confident shapes, considered limited palette", "3D render": "polished 3D render, soft global illumination, rich materials", Watercolour: "loose watercolour on textured paper, visible pigment edges",
  "Ink drawing": "expressive ink drawing, varied line weight, cross-hatching", "Pixel art": "detailed pixel art, crisp pixels, limited palette", Product: "clean product photograph, softbox lighting, simple set",
};
const ROLES = { subject: "Same character or subject", style: "Same style", base: "Change this picture" } as const;
type Role = keyof typeof ROLES;
interface Ref { file: Creation; role: Role }

const TOOLS = [
  { id: "generate", label: "Create" }, { id: "edit", label: "Edit" }, { id: "erase", label: "Erase" }, { id: "remove_background", label: "Remove background" }, { id: "upscale", label: "Upscale" }, { id: "enhance", label: "Restore" },
] as const;
type Tool = (typeof TOOLS)[number]["id"];

export function ImageStudio({ query }: { query: Record<string, string | undefined> }) {
  const [tool, setTool] = useState<Tool>(TOOLS.some((t) => t.id === query.tool) ? (query.tool as Tool) : "generate");
  const [prompt, setPrompt] = useState("");
  const [source, setSource] = useState<Creation | null>(null);
  const library = useCreations({ kind: ["image"] });
  const [open, setOpen] = useState<Creation | null>(null);
  useCreation(query.from, setSource);
  useEffect(() => {
    const idea = sessionStorage.getItem("studio-idea");
    if (!idea) return;
    sessionStorage.removeItem("studio-idea");
    // Carried over from the home page.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrompt(idea);
  }, []);
  const made = (list: Creation[] | null) => list && library.add(list);
  return (
    <div className="sky relative flex min-h-full flex-col">
      <div className="mx-auto w-full max-w-[1500px] flex-1 px-4 pt-5 sm:px-8">
        <h1 className="sr-only">Image Studio</h1>
        <Tabs label="Image tools" value={tool} onChange={setTool} items={TOOLS as never} />
        {tool !== "generate" && (
          <div className="mb-8">
            <SourceTool key={tool} tool={tool} source={source} setSource={setSource} onMade={made} />
          </div>
        )}
        {library.items?.length ? (
          <Mosaic items={library.items} onOpen={setOpen} />
        ) : (
          library.items && <Empty title="Your images will appear here">Describe something below, or start from a picture of your own. Only you can see them.</Empty>
        )}
        {library.more && (
          <Button variant="secondary" className="mx-auto mt-3 block" onClick={library.loadMore}>
            Show more
          </Button>
        )}
      </div>
      {tool === "generate" && <PromptBar prompt={prompt} setPrompt={setPrompt} onMade={made} />}
      <CreationDialog
        creation={open && (library.items?.find((c) => c.id === open.id) ?? null)} onClose={() => setOpen(null)} onChange={library.patch} onDelete={library.drop}
        onReuse={(c) => {
          setTool("generate");
          setPrompt(typeof c.params.typed === "string" ? c.params.typed : c.prompt);
          setOpen(null);
        }}
      />
    </div>
  );
}

function PromptBar({ prompt, setPrompt, onMade }: { prompt: string; setPrompt: (v: string) => void; onMade: (c: Creation[] | null) => void }) {
  const store = useAppStore();
  const [refs, setRefs] = useState<Ref[]>([]);
  const [style, setStyle] = useState("No style");
  const [count, setCount] = useState(1);
  const [picking, setPicking] = useState(false);
  const { upload } = useUpload();
  const task = useTask(refs.length ? "edit" : "generate");
  const settings = useMediaSettings(task);
  const { generate, busy } = useGenerate();
  const maxBatch = useApp((s) => s.plan.max_batch);
  const most = task.model?.options.max_images ?? 4;
  const cost = costFor(task.model, { resolution: settings.resolution }) * count;
  const add = (list: Creation[]) => setRefs((r) => [...r, ...list.map((file) => ({ file, role: "subject" as Role }))].slice(0, most));
  const submit = async () => {
    const guide = refs.map((r, i) => `Image ${i + 1}: ${r.role === "subject" ? "keep this exact character or subject, with the same face, proportions, colours and details" : r.role === "style" ? "use its style, palette and technique, not its contents" : "change this picture as described and keep everything else as it is"}.`);
    const full = [prompt.trim(), STYLES[style] && `Style: ${STYLES[style]}.`, ...guide].filter(Boolean).join("\n");
    onMade(
      await generate({
        model: task.model!.id, task: refs.length ? "edit" : "generate", prompt: full, count, aspect: settings.aspect, resolution: settings.resolution,
        inputs: refs.map((r) => ({ role: "image", id: r.file.id })), note: { title: prompt.trim().slice(0, 200), typed: prompt.trim().slice(0, 300), style },
      }),
    );
  };
  if (!task.connected)
    return (
      <div className="sticky bottom-0 z-10 mx-auto w-full max-w-3xl p-4">
        <NotSetUp what="Image generation" />
      </div>
    );
  return (
    <div className="pointer-events-none sticky bottom-0 z-10 px-3 pt-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <form
        className="glass pointer-events-auto mx-auto max-w-4xl rounded-2xl p-3 focus-within:border-accent"
        onSubmit={(e) => (e.preventDefault(), void submit())}
        onDragOver={(e) => e.preventDefault()}
        onDrop={async (e) => {
          e.preventDefault();
          add(await upload([...e.dataTransfer.files]));
        }}
      >
        {refs.length > 0 && (
          <ul className="mb-2 flex gap-2 overflow-x-auto pb-1">
            {refs.map((r) => (
              <li key={r.file.id} className="relative flex shrink-0 items-center gap-2 rounded-xl border border-line bg-bg/60 p-1.5 pr-8">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mediaUrl(r.file.id)} alt={r.file.title} className="size-11 rounded-lg object-cover" />
                <select aria-label={`How to use ${r.file.title}`} className="bg-transparent text-sm" value={r.role} onChange={(e) => setRefs((l) => l.map((x) => (x === r ? { ...x, role: e.target.value as Role } : x)))}>
                  {Object.entries(ROLES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <button type="button" aria-label={`Remove ${r.file.title}`} onClick={() => setRefs((l) => l.filter((x) => x !== r))} className="absolute top-1.5 right-1.5 text-ink-3 hover:text-ink">
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-start gap-2">
          <button type="button" aria-label="Add a reference picture" title="Add a reference picture" onClick={() => setPicking(true)} className="grid size-10 shrink-0 place-items-center rounded-xl border border-line-strong text-ink-2 hover:text-ink">
            <ImagePlus size={18} />
          </button>
          <textarea
            aria-label="Describe your image" rows={2} maxLength={8000} value={prompt} onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (prompt.trim() && !busy) e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Describe the image you want"
            className="block max-h-48 min-h-11 w-full resize-none bg-transparent py-1.5 text-base outline-none [field-sizing:content] placeholder:text-ink-3 focus-visible:outline-none"
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <ModelPicker task={task} />
          <div className="flex h-9 items-center rounded-lg border border-line bg-bg/60" role="group" aria-label="How many">
            <button type="button" aria-label="Fewer" disabled={count === 1} onClick={() => setCount(count - 1)} className="grid h-full w-8 place-items-center disabled:opacity-40">
              <Minus size={13} />
            </button>
            <span className="w-7 text-center text-sm tabular-nums">{count}</span>
            <button
              type="button" aria-label="More" disabled={count === 4} className="grid h-full w-8 place-items-center disabled:opacity-40"
              onClick={() => (count >= maxBatch ? store.getState().set({ upgrade: { what: `Making ${count + 1} at once`, gain: "", rank: count + 1 > 2 ? 2 : 1 } }) : setCount(count + 1))}
            >
              <Plus size={13} />
            </button>
          </div>
          {settings.controls}
          <Choices label="Style" value={style} options={Object.keys(STYLES)} onChange={setStyle} />
          <ImprovePrompt value={prompt} onChange={setPrompt} about="an image model" />
          <GenerateButton task={task} cost={cost} busy={busy} disabled={!prompt.trim()} onClick={submit} className="ml-auto" />
        </div>
      </form>
      <AssetPicker open={picking} onClose={() => setPicking(false)} kinds={["image"]} onPick={add} many />
    </div>
  );
}

const COPY: Record<Exclude<Tool, "generate">, { button: string; hint: string; placeholder?: string }> = {
  edit: { button: "Edit image", hint: "Say what to change. Everything else stays as it is.", placeholder: "Make it snow, and give her a red scarf" },
  erase: { button: "Erase", hint: "Paint over what should go, or describe it in words.", placeholder: "Or name it: the person in the background" },
  remove_background: { button: "Remove background", hint: "Leaves the subject on a see-through background." },
  upscale: { button: "Upscale", hint: "Makes the picture larger and rebuilds fine detail." },
  enhance: { button: "Restore", hint: "Repairs blur, noise and damage in old or low-quality photos." },
};

function SourceTool({ tool, source, setSource, onMade }: { tool: Exclude<Tool, "generate">; source: Creation | null; setSource: (c: Creation | null) => void; onMade: (c: Creation[] | null) => void }) {
  const [prompt, setPrompt] = useState("");
  const [brushed, setBrushed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const kind: MediaTask = tool === "erase" ? (brushed ? "erase" : "erase_prompt") : tool;
  const task = useTask(kind);
  const settings = useMediaSettings(task);
  const { generate, busy } = useGenerate();
  const copy = COPY[tool];
  if (!task.connected) return <NotSetUp what={TOOLS.find((t) => t.id === tool)!.label} />;
  const ready = source && (tool === "edit" ? prompt.trim() : tool === "erase" ? brushed || prompt.trim() : true);
  const submit = async () => {
    // The brush draws in colour on a see-through layer; the model wants white on black.
    let mask: string | undefined;
    if (kind === "erase" && canvas.current) {
      const c = canvas.current;
      const out = document.createElement("canvas");
      [out.width, out.height] = [c.width, c.height];
      const ctx = out.getContext("2d")!;
      const pixels = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const v = pixels.data[i + 3] > 40 ? 255 : 0;
        pixels.data.set([v, v, v, 255], i);
      }
      ctx.putImageData(pixels, 0, 0);
      mask = out.toDataURL("image/png").split(",")[1];
    }
    onMade(await generate({ model: task.model!.id, task: kind, prompt: kind === "erase" ? "" : prompt, inputs: [{ role: "image", id: source!.id }], mask, resolution: settings.resolution, aspect: tool === "edit" ? settings.aspect : undefined, note: prompt ? { title: prompt.slice(0, 200) } : undefined }));
  };
  return (
    <div className="grid gap-5 rounded-2xl border border-line bg-raised p-4 sm:p-5 lg:grid-cols-[1fr_340px]">
      {tool === "erase" && source ? <Brush key={source.id} source={source} canvas={canvas} onChange={setBrushed} /> : <FileSlot label="Picture" kinds={["image"]} value={source} onChange={setSource} className="[&_img]:h-[min(46dvh,420px)]" />}
      <div className="flex flex-col gap-3">
        <p className="text-ink-2">{copy.hint}</p>
        {copy.placeholder && <textarea aria-label="What to change" className="field min-h-24" placeholder={copy.placeholder} value={prompt} maxLength={4000} onChange={(e) => setPrompt(e.target.value)} />}
        <div className="flex flex-wrap gap-1.5">
          <ModelPicker task={task} />
          {settings.controls}
          {tool === "erase" && source && (
            <button type="button" className={chip} onClick={() => setSource(null)}>
              Another picture
            </button>
          )}
        </div>
        <GenerateButton task={task} cost={costFor(task.model, { resolution: settings.resolution })} busy={busy} disabled={!ready} label={copy.button} onClick={submit} className="mt-auto" />
      </div>
    </div>
  );
}

function Brush({ source, canvas, onChange }: { source: Creation; canvas: React.RefObject<HTMLCanvasElement | null>; onChange: (has: boolean) => void }) {
  const [size, setSize] = useState(48);
  const last = useRef<[number, number] | null>(null);
  const at = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * e.currentTarget.width, ((e.clientY - box.top) / box.height) * e.currentTarget.height];
  };
  const paint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = e.currentTarget.getContext("2d")!;
    const p = at(e);
    ctx.strokeStyle = "rgb(176 107 255 / 1)";
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = (size * e.currentTarget.width) / e.currentTarget.getBoundingClientRect().width;
    ctx.beginPath();
    ctx.moveTo(...(last.current ?? p));
    ctx.lineTo(p[0] + 0.01, p[1]);
    ctx.stroke();
    last.current = p;
    onChange(true);
  };
  return (
    <div>
      <div className="relative mx-auto w-fit overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={mediaUrl(source.id)} alt={source.title} className="max-h-[min(56dvh,560px)] max-w-full" />
        <canvas
          ref={canvas} width={source.width ?? 1024} height={source.height ?? 1024} aria-label="Paint over what to remove"
          className={clsx("absolute inset-0 h-full w-full cursor-crosshair touch-none opacity-60")}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            last.current = null;
            paint(e);
          }}
          onPointerMove={(e) => e.buttons && paint(e)}
          onPointerUp={() => (last.current = null)}
        />
      </div>
      <div className="mt-3 flex items-center gap-3 text-sm text-ink-2">
        <label className="flex flex-1 items-center gap-3">
          Brush size <input type="range" min={10} max={160} value={size} onChange={(e) => setSize(+e.target.value)} className="flex-1" />
        </label>
        <Button
          variant="secondary" size="sm"
          onClick={() => {
            canvas.current!.getContext("2d")!.clearRect(0, 0, canvas.current!.width, canvas.current!.height);
            onChange(false);
          }}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
