"use client";

import { Check, Copy, WrapText } from "lucide-react";
import { marked } from "marked";
import { memo, useMemo, useRef, useState, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { copyText } from "@/lib/copy";

const LANGUAGE_NAMES: Record<string, string> = {
  js: "JavaScript", javascript: "JavaScript", ts: "TypeScript", typescript: "TypeScript", tsx: "TSX", jsx: "JSX",
  py: "Python", python: "Python", sh: "Shell", bash: "Bash", html: "HTML", xml: "XML", css: "CSS", sql: "SQL",
  json: "JSON", yaml: "YAML", yml: "YAML", cpp: "C++", csharp: "C#", cs: "C#", go: "Go", rust: "Rust", java: "Java",
  php: "PHP", ruby: "Ruby", swift: "Swift", kotlin: "Kotlin", md: "Markdown", markdown: "Markdown",
};

function CodeBlock({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(false);
  const className = String((children as { props?: { className?: string } })?.props?.className ?? "");
  const language = /language-([\w+#-]+)/.exec(className)?.[1] ?? "";
  return (
    <div className="my-4 overflow-hidden rounded-xl border border-line bg-code">
      <div className="flex h-9 items-center justify-between border-b border-line pr-1 pl-3.5 text-[13px] text-ink-3">
        <span>{LANGUAGE_NAMES[language] ?? (language || "Text")}</span>
        <span className="flex">
          <button
            type="button"
            onClick={() => setWrap((v) => !v)}
            aria-pressed={wrap}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-ink/8 hover:text-ink"
          >
            <WrapText size={14} /> <span className="max-sm:sr-only">{wrap ? "Unwrap" : "Wrap"}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              if (await copyText(ref.current?.textContent ?? "")) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }
            }}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-ink/8 hover:text-ink"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
          </button>
        </span>
      </div>
      <pre
        ref={ref}
        tabIndex={0}
        className={`code-body p-3.5 ${wrap ? "whitespace-pre-wrap" : "overflow-x-auto"}`}
      >
        {children}
      </pre>
    </div>
  );
}

const components: Components = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => (
    <div className="table-scroll" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  ),
  // Loading images picked by the model would let a malicious page leak chat contents through the URL.
  img: ({ src, alt }) =>
    typeof src === "string" ? (
      <a href={src} target="_blank" rel="noopener noreferrer nofollow">
        {alt || "View image"}
      </a>
    ) : null,
};

const Block = memo(function Block({ source }: { source: string }) {
  return (
    <div>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: false }]]}
        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }], [rehypeHighlight, { detect: false }]]}
        components={components}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
});

/**
 * Splits the text into top-level blocks and memoises each one, so while a long answer
 * streams in, only the block being written is parsed again.
 */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const normalized = text.replace(/\\\[([\s\S]+?)\\\]/g, "$$$$\n$1\n$$$$").replace(/\\\((.+?)\\\)/g, "$$$$$1$$$$");
    // Footnotes and reference links need the whole document at once.
    if (/^\[[^\]]+\]:/m.test(normalized)) return [normalized];
    const merged: string[] = [];
    for (const { raw } of marked.lexer(normalized)) {
      const last = merged.at(-1);
      // Keep multi-line $$ maths $$ in one piece.
      if (last !== undefined && (last.split("$$").length - 1) % 2 === 1 && !last.startsWith("```")) merged[merged.length - 1] += raw;
      else merged.push(raw);
    }
    return merged.filter((b) => b.trim());
  }, [text]);
  return (
    <div className="prose-nova">
      {blocks.map((source, i) => (
        <Block key={i} source={source} />
      ))}
    </div>
  );
});
