"use client";

import { cpp } from "@codemirror/lang-cpp";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { sql } from "@codemirror/lang-sql";
import { StreamLanguage } from "@codemirror/language";
import { oneDark } from "@codemirror/theme-one-dark";
import { Prec } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import CodeMirror from "@uiw/react-codemirror";
import { useMemo, useSyncExternalStore } from "react";
import { lua } from "@codemirror/legacy-modes/mode/lua";

const language = (path: string) => {
  const ext = path.split(".").pop() ?? "";
  if (/^(js|mjs|jsx|ts|tsx)$/.test(ext)) return javascript({ jsx: ext.endsWith("x"), typescript: ext.startsWith("ts") });
  if (/^luau?$/.test(ext)) return StreamLanguage.define(lua);
  if (/^(c|h|cc|cpp|hpp|cs)$/.test(ext)) return cpp();
  return { html: html(), css: css(), json: json(), md: markdown(), py: python(), sql: sql(), java: java() }[ext] ?? null;
};
// Ahead of the colour theme, which has a background of its own.
const base = Prec.highest(EditorView.theme({ "&": { height: "100%", fontSize: "13.5px", backgroundColor: "transparent" }, ".cm-scroller": { fontFamily: "var(--font-mono, ui-monospace, monospace)" }, ".cm-gutters": { backgroundColor: "transparent", border: "none" } }));

const watch = (change: () => void) => {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const media = matchMedia("(prefers-color-scheme: light)");
  media.addEventListener("change", change);
  return () => (observer.disconnect(), media.removeEventListener("change", change));
};
const isDark = () => {
  const theme = document.documentElement.dataset.theme;
  return theme === "light" ? false : theme === "system" ? !matchMedia("(prefers-color-scheme: light)").matches : true;
};

export default function CodeEditor({ path, value, onChange }: { path: string; value: string; onChange: (v: string) => void }) {
  const dark = useSyncExternalStore(watch, isDark, () => true);
  const extensions = useMemo(() => {
    const l = language(path);
    return [...(l ? [l] : []), base, EditorView.contentAttributes.of({ "aria-label": path })];
  }, [path]);
  return <CodeMirror value={value} height="100%" className="h-full" theme={dark ? oneDark : "light"} extensions={extensions} onChange={onChange} />;
}
