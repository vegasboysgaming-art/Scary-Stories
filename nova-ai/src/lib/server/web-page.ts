import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { ApiError } from "./http";

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 128], ["::1", 128], ["64:ff9b::", 96], ["2001:db8::", 32], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) {
  blocked.addSubnet(net, bits, "ipv6");
}

/** True for addresses on this machine or a private network, which a website reader must never reach. */
export function isPrivateAddress(address: string) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  const ip = mapped ?? address;
  const version = isIP(ip);
  // Any other way of writing an IPv4 address inside IPv6 is refused as well.
  if (!version || /^::ffff:/i.test(ip)) return true;
  return blocked.check(ip, version === 4 ? "ipv4" : "ipv6");
}

const unreachable = () => new ApiError(400, "That address can't be opened. Use the public address of a web page.");
const MAX_BYTES = 3_000_000;

function get(url: URL): Promise<{ status: number; location?: string; type: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const request = (url.protocol === "https:" ? https : http).get(
      url,
      {
        timeout: 12_000,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; PageReader/1.0)", Accept: "text/html,text/plain;q=0.9" },
        // Checked at the moment of connecting, so a name can't point somewhere else after the check.
        lookup: (host, options, callback) => {
          dnsLookup(host, { ...options, all: true }, (error, found) => {
            const list = (found as unknown as LookupAddress[]) ?? [];
            if (error || !list.length) return callback(error ?? new Error("Not found"), "", 4);
            if (list.some((a) => isPrivateAddress(a.address))) return callback(unreachable(), "", 4);
            if (options.all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, list);
            callback(null, list[0].address, list[0].family);
          });
        },
      },
      (response) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () =>
          resolve({ status: response.statusCode ?? 0, location: response.headers.location, type: response.headers["content-type"] ?? "", body: Buffer.concat(chunks) });
        response.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          if ((size += chunk.length) > MAX_BYTES) {
            finish();
            response.destroy();
          }
        });
        response.on("end", finish);
        response.on("error", reject);
      },
    );
    const limit = setTimeout(() => request.destroy(new Error("Too slow")), 20_000);
    request.on("timeout", () => request.destroy(new Error("Too slow")));
    request.on("close", () => clearTimeout(limit));
    request.on("error", reject);
  });
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”" };

export function htmlToText(html: string) {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
  const decode = (s: string) =>
    s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, code: string) => {
      if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? all;
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    });
  const text = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/?(p|div|section|article|header|footer|li|ul|ol|tr|table|h[1-6]|br|blockquote|pre)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return { title: decode(title).replace(/\s+/g, " ").trim(), text: decode(text).replace(/[ \t\r\f]+/g, " ").replace(/ ?\n[ \n]*/g, "\n").trim() };
}

/** Reads one public web page as plain text. */
export async function readPage(address: string): Promise<{ url: string; title: string; text: string }> {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`);
  } catch {
    throw unreachable();
  }
  for (let hop = 0; hop < 5; hop++) {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || (isIP(host) && isPrivateAddress(host))) throw unreachable();
    if (url.port && !["80", "443"].includes(url.port)) throw unreachable();
    let page;
    try {
      page = await get(url);
    } catch (error) {
      throw error instanceof ApiError ? error : new ApiError(502, "That page didn't answer. Check the address and try again.");
    }
    if (page.status >= 300 && page.status < 400 && page.location) {
      url = new URL(page.location, url);
      continue;
    }
    if (page.status >= 400) throw new ApiError(502, `That page answered with an error (${page.status}).`);
    if (!/text\/|xhtml|json/.test(page.type)) throw new ApiError(415, "That address isn't a web page. To read a file, attach it instead.");
    const raw = page.body.toString("utf8");
    const { title, text } = /html/.test(page.type) ? htmlToText(raw) : { title: "", text: raw };
    if (!text) throw new ApiError(422, "No text was found on that page. It may only work inside a browser.");
    return { url: url.href, title: title || url.hostname, text: text.slice(0, 120_000) };
  }
  throw new ApiError(502, "That address keeps redirecting.");
}
