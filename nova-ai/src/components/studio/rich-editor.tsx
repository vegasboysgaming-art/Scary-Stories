"use client";

import { TableKit } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Code, Heading1, Heading2, Italic, Link2, List, ListOrdered, Quote, Redo2, Strikethrough, Table2, Undo2 } from "lucide-react";
import { useImperativeHandle, useState, type Ref } from "react";
import { Button, Dialog, Field, IconButton } from "@/components/ui";

export interface RichHandle {
  context: () => { text: string; selected: boolean };
  use: (markdown: string, where: "replace" | "insert") => void;
}

export default function RichEditor({ start, onChange, ref }: { start: string; onChange: (markdown: string) => void; ref?: Ref<RichHandle> }) {
  const [linking, setLinking] = useState<string | null>(null);
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: { openOnClick: false, protocols: ["http", "https", "mailto"] } }), TableKit, Markdown],
    content: start, contentType: "markdown", immediatelyRender: false,
    editorProps: { attributes: { class: "prose-nova doc-page outline-none", "aria-label": "Document", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => onChange(editor.getMarkdown()),
  });
  useImperativeHandle(ref, () => ({
    context: () => {
      if (!editor) return { text: start, selected: false };
      const { from, to, empty } = editor.state.selection;
      return empty ? { text: editor.getMarkdown(), selected: false } : { text: editor.state.doc.textBetween(from, to, "\n\n"), selected: true };
    },
    use: (markdown, where) => {
      if (!editor) return;
      const { empty, to } = editor.state.selection;
      if (where === "insert") editor.chain().focus().insertContentAt(to, markdown, { contentType: "markdown" }).run();
      else if (empty) editor.chain().focus().setContent(markdown, { contentType: "markdown", emitUpdate: true }).run();
      else editor.chain().focus().insertContent(markdown, { contentType: "markdown" }).run();
    },
  }), [editor, start]);
  const on = useEditorState({ editor, selector: ({ editor: e }) => e && { bold: e.isActive("bold"), italic: e.isActive("italic"), strike: e.isActive("strike"), h1: e.isActive("heading", { level: 1 }), h2: e.isActive("heading", { level: 2 }), bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"), quote: e.isActive("blockquote"), code: e.isActive("code"), link: e.isActive("link"), undo: e.can().undo(), redo: e.can().redo() } });
  if (!editor || !on) return null;
  const run = () => editor.chain().focus();
  const tools = [
    ["Heading", Heading1, on.h1, () => run().toggleHeading({ level: 1 }).run()], ["Subheading", Heading2, on.h2, () => run().toggleHeading({ level: 2 }).run()],
    ["Bold", Bold, on.bold, () => run().toggleBold().run()], ["Italic", Italic, on.italic, () => run().toggleItalic().run()], ["Strikethrough", Strikethrough, on.strike, () => run().toggleStrike().run()],
    ["Code", Code, on.code, () => run().toggleCode().run()], ["Link", Link2, on.link, () => setLinking(editor.getAttributes("link").href ?? "")],
    ["Bulleted list", List, on.bullet, () => run().toggleBulletList().run()], ["Numbered list", ListOrdered, on.ordered, () => run().toggleOrderedList().run()], ["Quote", Quote, on.quote, () => run().toggleBlockquote().run()],
    ["Table", Table2, false, () => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()],
  ] as const;
  return (
    <>
      <div role="toolbar" aria-label="Formatting" className="sticky top-0 z-10 flex flex-wrap justify-center border-b border-line bg-bg/95 px-2 py-1 print:hidden">
        {tools.map(([label, Icon, active, act]) => <IconButton key={label} label={label} active={active} aria-pressed={active} onClick={act}><Icon size={16} /></IconButton>)}
        <IconButton label="Undo" disabled={!on.undo} onClick={() => run().undo().run()}><Undo2 size={16} /></IconButton>
        <IconButton label="Redo" disabled={!on.redo} onClick={() => run().redo().run()}><Redo2 size={16} /></IconButton>
      </div>
      <EditorContent editor={editor} className="mx-auto max-w-3xl px-6 py-8" />
      <Dialog open={linking !== null} onClose={() => setLinking(null)} title="Link">
        <form className="space-y-4" onSubmit={(e) => {
          e.preventDefault();
          const url = linking!.trim();
          if (!url) run().extendMarkRange("link").unsetLink().run();
          else run().extendMarkRange("link").setLink({ href: /^[a-z]+:/i.test(url) ? url : `https://${url}` }).run();
          setLinking(null);
        }}>
          <Field label="Address" hint="Leave empty to remove the link.">{(p) => <input {...p} autoFocus className="field" value={linking ?? ""} onChange={(e) => setLinking(e.target.value)} />}</Field>
          <Button type="submit" className="w-full">Save</Button>
        </form>
      </Dialog>
    </>
  );
}
