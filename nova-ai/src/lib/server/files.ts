import "server-only";
import type { AttachmentRef } from "@/lib/types";
import { ApiError } from "./http";

export const BUCKET = "attachments";
/** Extracted text beyond this is cut, and both the model and the user are told. */
const MAX_TEXT = 400_000;
const MAX_IMAGE_BYTES = 3_700_000;
const MAX_UNZIPPED = 200 * 1024 * 1024;

export interface ParsedFile {
  kind: AttachmentRef["kind"];
  mime: string;
  text: string | null;
  pages: number | null;
}

const startsWith = (b: Uint8Array, bytes: number[], at = 0) => bytes.every((v, i) => b[at + i] === v);

/** Decides what a file is from its contents, never from its name or claimed type. */
export async function parseFile(bytes: Uint8Array, name: string): Promise<ParsedFile> {
  if (!bytes.length) throw new ApiError(400, `${name} is empty.`);

  const image = sniffImage(bytes);
  if (image) {
    if (bytes.length > MAX_IMAGE_BYTES) throw new ApiError(413, `${name} is too large. Images can be up to 3.7 MB.`);
    return { kind: "image", mime: image, text: null, pages: null };
  }
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return parsePdf(bytes, name);
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return Buffer.from(bytes).includes("xl/workbook.xml") ? parseXlsx(bytes, name) : parseDocx(bytes, name);
  return parseText(bytes, name);
}

function sniffImage(b: Uint8Array) {
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (startsWith(b, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(b, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

async function parsePdf(bytes: Uint8Array, name: string): Promise<ParsedFile> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  try {
    // The parser takes ownership of the buffer, so give it a copy.
    const pdf = await getDocumentProxy(bytes.slice());
    const { totalPages, text } = await extractText(pdf, { mergePages: true });
    return { kind: "pdf", mime: "application/pdf", text: clip(text), pages: totalPages };
  } catch (error) {
    if (error instanceof Error && /password/i.test(`${error.name} ${error.message}`)) {
      throw new ApiError(422, `${name} is password-protected. Remove the password and upload it again.`);
    }
    throw new ApiError(422, `${name} couldn't be read. The PDF may be damaged.`);
  }
}

async function parseDocx(bytes: Uint8Array, name: string): Promise<ParsedFile> {
  const buffer = Buffer.from(bytes);
  if (unzippedSize(buffer) > MAX_UNZIPPED) throw new ApiError(413, `${name} is too large once unpacked.`);
  if (!buffer.includes("word/document.xml")) {
    throw new ApiError(415, `${name} isn't a supported type. Use images, PDF, Word (.docx), Excel (.xlsx) or text files.`);
  }
  try {
    const mammoth = (await import("mammoth")).default;
    const { value } = await mammoth.extractRawText({ buffer });
    return {
      kind: "text",
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      text: clip(value),
      pages: null,
    };
  } catch {
    throw new ApiError(422, `${name} couldn't be read. The document may be damaged.`);
  }
}

export const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Each sheet as CSV, which models read well and people can check. */
async function parseXlsx(bytes: Uint8Array, name: string): Promise<ParsedFile> {
  const buffer = Buffer.from(bytes);
  if (unzippedSize(buffer) > MAX_UNZIPPED) throw new ApiError(413, `${name} is too large once unpacked.`);
  try {
    const { default: readSheets } = await import("read-excel-file/node");
    const sheets = await readSheets(buffer);
    const cell = (v: unknown) => {
      const text = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
      return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const text = sheets.map((s) => `${sheets.length > 1 ? `# Sheet: ${s.sheet}\n` : ""}${s.data.map((row) => row.map(cell).join(",")).join("\n")}`).join("\n\n");
    return { kind: "text", mime: XLSX, text: clip(text), pages: null };
  } catch {
    throw new ApiError(422, `${name} couldn't be read. The spreadsheet may be damaged.`);
  }
}

function parseText(bytes: Uint8Array, name: string): ParsedFile {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (text.includes("\u0000")) throw new Error("binary");
    return { kind: "text", mime: "text/plain", text: clip(text), pages: null };
  } catch {
    throw new ApiError(415, `${name} isn't a supported type. Use images, PDF, Word (.docx), Excel (.xlsx) or text files.`);
  }
}

function clip(text: string) {
  const clean = text.replaceAll("\u0000", "").trim();
  if (clean.length <= MAX_TEXT) return clean;
  return `${clean.slice(0, MAX_TEXT)}\n\n[The rest of this file was cut off because it is very long. Tell the user if that affects your answer.]`;
}

/** Adds up the sizes declared in a zip's central directory, to refuse zip bombs early. */
function unzippedSize(zip: Buffer) {
  let total = 0;
  let at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  while (at >= 0 && at + 46 <= zip.length && zip.readUInt32LE(at) === 0x02014b50) {
    total += zip.readUInt32LE(at + 24);
    at += 46 + zip.readUInt16LE(at + 28) + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return total;
}
