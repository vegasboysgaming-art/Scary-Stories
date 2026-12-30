/** Turns a small web project into one page that can run in the preview, where nothing can be fetched. */
export type Files = Record<string, string>;

const MIME: Record<string, string> = { svg: "image/svg+xml", json: "application/json", txt: "text/plain" };
const encode = (type: string, text: string) => `data:${type};charset=utf-8,${encodeURIComponent(text)}`;

/** "../lib/a.js" from "src/app.js" → "lib/a.js" */
export function resolvePath(from: string, to: string) {
  if (/^[a-z]+:|^\/\/|^#/i.test(to)) return null;
  const parts = to.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const p of to.replace(/[?#].*$/, "").split("/")) {
    if (p === "..") parts.pop();
    else if (p && p !== ".") parts.push(p);
  }
  return parts.join("/");
}

const CONSOLE = `<script>(()=>{const send=(level,args)=>parent.postMessage({nova:"log",level,text:args.map(a=>{try{return typeof a==="string"?a:a instanceof Error?a.stack||a.message:JSON.stringify(a)}catch{return String(a)}}).join(" ").slice(0,4000)},"*");for(const l of["log","info","warn","error"]){const o=console[l];console[l]=(...a)=>{send(l,a);o.apply(console,a)}}addEventListener("error",e=>send("error",[e.message+(e.lineno?" (line "+e.lineno+")":"")]));addEventListener("unhandledrejection",e=>send("error",[e.reason]))})()</script>`;

export function bundle(files: Files, entry = "index.html"): string {
  const page = files[entry] ?? "";
  // Modules import each other by name through an import map, because relative paths mean nothing inside data: addresses.
  const link = (path: string, code: string) =>
    code.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(["'])([^"']+)\2/g, (all, before, quote, to) => {
      if (!/^[./]/.test(to)) return all;
      const target = resolvePath(path, to);
      const found = target && [target, `${target}.js`, `${target}/index.js`].find((t) => t in files);
      return found ? `${before}${quote}app/${found}${quote}` : all;
    });
  const imports = Object.fromEntries(Object.entries(files).filter(([p]) => /\.m?js$/.test(p)).map(([p, code]) => [`app/${p}`, encode("text/javascript", link(p, code))]));
  const css = (path: string) =>
    files[path].replace(/url\((["']?)([^)"']+)\1\)/g, (all, _q, to) => {
      const t = resolvePath(path, to);
      return t && t in files ? `url("${encode(MIME[t.split(".").pop()!] ?? "text/plain", files[t])}")` : all;
    });
  const html = page
    .replace(/<script\b([^>]*?)\bsrc=(["'])([^"']+)\2([^>]*)>\s*<\/script>/gi, (all, a, _q, src, b) => {
      const path = resolvePath(entry, src);
      if (!path || !(path in files)) return all;
      // A script that said "defer" ran after the page; inline ones can't, so it waits its turn as a data: address.
      const code = /type=["']module["']/.test(a + b) ? link(path, files[path]) : files[path];
      return `<script${a}${b} src="${encode("text/javascript", code).replace(/'/g, "%27")}"></script>`;
    })
    .replace(/(<script\b[^>]*type=["']module["'][^>]*>)([\s\S]*?)(<\/script>)/gi, (_all, open, code, close) => open + link(entry, code) + close)
    .replace(/<link\b[^>]*\bhref=(["'])([^"']+)\1[^>]*>/gi, (all, _q, href) => {
      const path = resolvePath(entry, href);
      return path && path in files && /\.css$/.test(path) ? `<style>${css(path).replace(/<\/style/gi, "<\\/style")}</style>` : all;
    })
    .replace(/(<(?:img|source|image)\b[^>]*?\b(?:src|href)=)(["'])([^"']+)\2/gi, (all, before, q, src) => {
      const path = resolvePath(entry, src);
      return path && path in files ? `${before}${q}${encode(MIME[path.split(".").pop()!] ?? "text/plain", files[path]).replace(/'/g, "%27")}${q}` : all;
    });
  const head = `${CONSOLE}<script type="importmap">${JSON.stringify({ imports }).replace(/</g, "\\u003c")}</script>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + head) : `<!doctype html>${head}${html.replace(/^\s*<!doctype[^>]*>/i, "")}`;
}

/** The files a reply contains: code blocks whose first line names a path. */
export function filesIn(reply: string): Files {
  const files: Files = {};
  for (const m of reply.matchAll(/^(`{3,})[ \t]*[\w+#-]*[ \t]+path=(\S+)[^\n]*\n([\s\S]*?)^\1[ \t]*$/gm)) {
    const path = resolvePath("", m[2].replace(/^["']|["']$/g, ""));
    if (path) files[path] = m[3];
  }
  return files;
}
/** The words around the files, for the conversation. */
export const wordsIn = (reply: string) => reply.replace(/^(`{3,})[ \t]*[\w+#-]*[ \t]+path=(\S+)[^\n]*\n[\s\S]*?(^\1[ \t]*$|$(?![\s\S]))/gm, (_a, _b, path) => `*${path}*\n`).trim();
