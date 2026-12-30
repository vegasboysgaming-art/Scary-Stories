"use client";

import { marked, type Token, type Tokens } from "marked";

/** Word and PowerPoint files, made in the browser from a document's Markdown. */

export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
export const fileName = (title: string, ending: string) => `${title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 80) || "Document"}.${ending}`;

const plain = (tokens: Token[] = []): string => tokens.map((t) => ("tokens" in t && t.tokens ? plain(t.tokens) : t.type === "br" ? "\n" : "text" in t ? decode(String(t.text)) : "")).join("");
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e as "amp"]!);

export async function toDocx(markdown: string, title: string): Promise<Blob> {
  const d = await import("docx");
  type Style = { bold?: boolean; italics?: boolean; strike?: boolean };
  type Run = InstanceType<typeof d.TextRun> | InstanceType<typeof d.ExternalHyperlink>;
  const runs = (tokens: Token[] = [], style: Style = {}): Run[] =>
    tokens.flatMap((t): Run[] => {
      if (t.type === "strong") return runs(t.tokens, { ...style, bold: true });
      if (t.type === "em") return runs(t.tokens, { ...style, italics: true });
      if (t.type === "del") return runs(t.tokens, { ...style, strike: true });
      if (t.type === "br") return [new d.TextRun({ break: 1 })];
      if (t.type === "codespan") return [new d.TextRun({ ...style, text: decode(t.text), font: "Consolas" })];
      if (t.type === "link" && /^(https?|mailto):/.test(t.href)) return [new d.ExternalHyperlink({ link: t.href, children: [new d.TextRun({ ...style, text: plain(t.tokens), style: "Hyperlink" })] })];
      if ("tokens" in t && t.tokens) return runs(t.tokens, style);
      return "text" in t ? [new d.TextRun({ ...style, text: decode(String(t.text)) })] : [];
    });
  let lists = 0;
  type Block = InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>;
  const list = (l: Tokens.List, level: number, instance: number): Block[] =>
    l.items.flatMap((item) => {
      const inner = item.tokens.filter((t) => t.type !== "list");
      const mark = item.task ? (item.checked ? "☑ " : "☐ ") : "";
      return [
        new d.Paragraph({
          ...(l.ordered ? { numbering: { reference: "numbers", level: Math.min(level, 4), instance } } : { bullet: { level: Math.min(level, 4) } }),
          children: [...(mark ? [new d.TextRun(mark)] : []), ...inner.flatMap((t) => runs("tokens" in t && t.tokens ? t.tokens : [t]))],
        }),
        ...item.tokens.filter((t) => t.type === "list").flatMap((t) => list(t as Tokens.List, level + 1, ++lists)),
      ];
    });
  const LEVELS = [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3, d.HeadingLevel.HEADING_4, d.HeadingLevel.HEADING_5, d.HeadingLevel.HEADING_6];
  const blocks = (tokens: Token[]): Block[] =>
    tokens.flatMap((t): Block[] => {
      if (t.type === "heading") return [new d.Paragraph({ heading: LEVELS[t.depth - 1], children: runs(t.tokens), spacing: { before: 240, after: 120 } })];
      if (t.type === "paragraph" || t.type === "text") return [new d.Paragraph({ children: runs("tokens" in t && t.tokens ? t.tokens : [t]), spacing: { after: 160 } })];
      if (t.type === "list") return list(t as Tokens.List, 0, ++lists);
      if (t.type === "blockquote") return (t.tokens ?? []).map((x) => new d.Paragraph({ children: runs("tokens" in x && x.tokens ? x.tokens : [x], { italics: true }), indent: { left: 480 }, spacing: { after: 160 } }));
      if (t.type === "code") return String(t.text).split("\n").map((line) => new d.Paragraph({ children: [new d.TextRun({ text: line, font: "Consolas", size: 20 })] }));
      if (t.type === "hr") return [new d.Paragraph({ thematicBreak: true })];
      if (t.type === "table") {
        const table = t as Tokens.Table;
        const row = (cells: Tokens.TableCell[], head: boolean) => new d.TableRow({ tableHeader: head, children: cells.map((c) => new d.TableCell({ margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [new d.Paragraph({ children: runs(c.tokens, head ? { bold: true } : {}) })] })) });
        return [new d.Table({ width: { size: 100, type: d.WidthType.PERCENTAGE }, rows: [row(table.header, true), ...table.rows.map((r) => row(r, false))] }), new d.Paragraph("")];
      }
      return [];
    });
  const file = new d.Document({
    title, creator: "NOVA AI",
    styles: { default: { document: { run: { font: "Calibri", size: 23 } } } },
    numbering: { config: [{ reference: "numbers", levels: Array.from({ length: 5 }, (_, i) => ({ level: i, format: d.LevelFormat.DECIMAL, text: `%${i + 1}.`, alignment: d.AlignmentType.START, style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } } })) }] },
    sections: [{ children: blocks(marked.lexer(markdown)) }],
  });
  return d.Packer.toBlob(file);
}

export interface Slide {
  title: string;
  points: { text: string; level: number }[];
  table?: string[][];
}

/** One slide per heading, split again when there's more than fits. */
export function slidesFrom(markdown: string): Slide[] {
  const slides: Slide[] = [];
  const now = () => slides.at(-1) ?? (slides.push({ title: "", points: [] }), slides[0]);
  const points = (l: Tokens.List, level: number) => {
    for (const item of l.items) {
      const text = item.tokens.filter((t) => t.type !== "list").map((t) => plain([t])).join(" ").trim();
      if (text) now().points.push({ text, level });
      for (const t of item.tokens) if (t.type === "list") points(t as Tokens.List, Math.min(level + 1, 2));
    }
  };
  for (const t of marked.lexer(markdown)) {
    if (t.type === "heading") slides.push({ title: plain(t.tokens), points: [] });
    else if (t.type === "list") points(t as Tokens.List, 0);
    else if (t.type === "table") now().table = [(t as Tokens.Table).header, ...(t as Tokens.Table).rows].map((r) => r.map((c) => plain(c.tokens)));
    else if (t.type === "paragraph" || t.type === "blockquote") now().points.push({ text: plain(t.tokens), level: 0 });
  }
  return slides.flatMap((s) => {
    const parts: Slide[] = [];
    let size = 0;
    for (const p of s.points) {
      const lines = Math.ceil(p.text.length / 75) + 0.3;
      if (!parts.length || size + lines > 9) {
        parts.push({ title: s.title, points: [] });
        size = 0;
      }
      parts.at(-1)!.points.push(p);
      size += lines;
    }
    if (s.table) parts.push({ title: s.title, points: [], table: s.table });
    return parts.length ? parts : [s];
  });
}

export async function toPptx(markdown: string, title: string): Promise<Blob> {
  const Pptx = (await import("pptxgenjs")).default;
  const p = new Pptx();
  p.layout = "LAYOUT_WIDE";
  p.title = title;
  p.author = "NOVA AI";
  for (const [i, s] of slidesFrom(markdown).entries()) {
    const slide = p.addSlide();
    const cover = i === 0 && !s.points.length && !s.table;
    slide.background = { color: cover ? "0B0D17" : "FFFFFF" };
    slide.addText(s.title || title, cover ? { x: 0.9, y: 2.4, w: 11.5, h: 2.4, fontSize: 48, bold: true, color: "FFFFFF", fontFace: "Calibri", valign: "middle", fit: "shrink" } : { x: 0.7, y: 0.4, w: 11.9, h: 1, fontSize: 30, bold: true, color: "14172A", fontFace: "Calibri", valign: "middle", fit: "shrink" });
    if (s.points.length)
      slide.addText(
        s.points.map((x) => ({ text: x.text, options: { bullet: s.points.length > 1, indentLevel: x.level, breakLine: true, paraSpaceAfter: 8 } })),
        { x: 0.7, y: 1.6, w: 11.9, h: 5.3, fontSize: s.points.length > 1 ? 20 : 24, color: "2B3050", fontFace: "Calibri", valign: "top", fit: "shrink" },
      );
    if (s.table) slide.addTable(s.table.map((r, k) => r.map((text) => ({ text, options: { bold: !k, fill: { color: k ? "FFFFFF" : "E9ECFB" } } }))), { x: 0.7, y: 1.6, w: 11.9, fontSize: 14, color: "2B3050", border: { type: "solid", color: "C9CEE6", pt: 0.75 }, autoPage: true });
  }
  return (await p.write({ outputType: "blob" })) as Blob;
}
