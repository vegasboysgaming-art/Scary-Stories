/** A small spreadsheet: cells hold text, numbers or formulas such as =SUM(B2:B9)*1.2. */
export type Sheet = string[][];

export const columnName = (i: number): string => (i >= 26 ? columnName(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const columnIndex = (name: string) => [...name.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const isNumber = (s: string) => /^\s*-?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?\s*$/.test(s) && /\d/.test(s);
export const toNumber = (s: string) => Number(s.replace(/,/g, ""));

const FUNCTIONS: Record<string, (n: number[]) => number> = {
  SUM: (n) => n.reduce((a, b) => a + b, 0), AVERAGE: (n) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : NaN), MIN: (n) => (n.length ? Math.min(...n) : 0),
  MAX: (n) => (n.length ? Math.max(...n) : 0), COUNT: (n) => n.length, ROUND: ([v, d = 0]) => Math.round(v * 10 ** d) / 10 ** d, ABS: ([v]) => Math.abs(v),
};

/** What a cell shows. Formulas are parsed, never run as code. */
export function valueOf(sheet: Sheet, row: number, col: number, seen: string[] = []): string {
  const raw = sheet[row]?.[col] ?? "";
  if (!raw.startsWith("=")) return raw;
  const key = `${row},${col}`;
  if (seen.includes(key)) return "#LOOP";
  try {
    const n = calculate(sheet, raw.slice(1), [...seen, key]);
    return Number.isFinite(n) ? String(Math.round(n * 1e10) / 1e10) : "#ERROR";
  } catch (e) {
    return (e as Error).message === "loop" ? "#LOOP" : "#ERROR";
  }
}

function calculate(sheet: Sheet, formula: string, seen: string[]): number {
  const tokens = formula.match(/\$?[A-Za-z]{1,3}\$?\d+|[A-Za-z]+|\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+|\S/g) ?? [];
  let i = 0;
  const cell = (ref: string) => {
    const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref);
    if (!m) throw new Error("bad");
    return [Number(m[2]) - 1, columnIndex(m[1])] as const;
  };
  const read = (r: number, c: number) => {
    const v = valueOf(sheet, r, c, seen);
    if (v === "#LOOP") throw new Error("loop");
    if (v === "#ERROR") throw new Error("bad");
    return v;
  };
  const args = (): number[] => {
    const list: number[] = [];
    while (tokens[i] !== ")") {
      if (tokens[i] === undefined) throw new Error("bad");
      if (tokens[i + 1] === ":") {
        const [r1, c1] = cell(tokens[i]);
        const [r2, c2] = cell(tokens[i + 2]);
        i += 3;
        for (let r = Math.min(r1, r2); r <= Math.min(Math.max(r1, r2), sheet.length - 1); r++)
          for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
            const v = read(r, c);
            if (isNumber(v)) list.push(toNumber(v));
          }
      } else list.push(sum());
      if (tokens[i] === "," || tokens[i] === ";") i++;
      else if (tokens[i] !== ")") throw new Error("bad");
    }
    i++;
    return list;
  };
  const atom = (): number => {
    const t = tokens[i++];
    if (t === undefined) throw new Error("bad");
    if (t === "-") return -power();
    if (t === "+") return power();
    if (t === "(") {
      const v = sum();
      if (tokens[i++] !== ")") throw new Error("bad");
      return v;
    }
    if (/^[\d.]/.test(t)) {
      const n = Number(t);
      if (tokens[i] !== "%") return n;
      i++;
      return n / 100;
    }
    if (tokens[i] === "(") {
      const f = FUNCTIONS[t.toUpperCase()];
      if (!f) throw new Error("bad");
      i++;
      return f(args());
    }
    const v = read(...cell(t));
    if (!v.trim()) return 0;
    if (!isNumber(v)) throw new Error("bad");
    return toNumber(v);
  };
  const power = (): number => {
    const v = atom();
    return tokens[i] === "^" ? (i++, v ** power()) : v;
  };
  const product = (): number => {
    let v = power();
    while (tokens[i] === "*" || tokens[i] === "/") v = tokens[i++] === "*" ? v * power() : v / power();
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (tokens[i] === "+" || tokens[i] === "-") v = tokens[i++] === "+" ? v + product() : v - product();
    return v;
  };
  const result = sum();
  if (i < tokens.length) throw new Error("bad");
  return result;
}

export function parseCsv(text: string, comma = ","): Sheet {
  const rows: Sheet = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const row = rows.at(-1)!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') row[row.length - 1] += text[++i];
      else if (c === '"') quoted = false;
      else row[row.length - 1] += c;
    } else if (c === '"' && row.at(-1) === "") quoted = true;
    else if (c === comma) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  if (rows.length > 1 && rows.at(-1)!.join("") === "") rows.pop();
  return rows;
}

/** Cells that begin like a formula but aren't ours are quoted, so opening the file can't run anything. */
export const toCsv = (sheet: Sheet) =>
  sheet
    .map((r, i) =>
      r
        .map((_, j) => {
          const v = valueOf(sheet, i, j);
          const safe = /^[=+@\t]|^-(?!\d)/.test(v) ? `'${v}` : v;
          return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
        })
        .join(","),
    )
    .join("\n");

const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\0-\x08\x0b\x0c\x0e-\x1f]/g, "");

/** A real .xlsx workbook, with formulas kept live. */
export async function toXlsx(sheet: Sheet): Promise<Blob> {
  const { zipSync, strToU8 } = await import("fflate");
  const rows = sheet
    .map((r, i) => {
      const cells = r.map((raw, j) => {
        const at = `${columnName(j)}${i + 1}`;
        if (raw === "") return "";
        if (raw.startsWith("=")) {
          const v = valueOf(sheet, i, j);
          return isNumber(v) ? `<c r="${at}"><f>${xml(raw.slice(1))}</f><v>${toNumber(v)}</v></c>` : `<c r="${at}" t="inlineStr"><is><t>${xml(raw)}</t></is></c>`;
        }
        return isNumber(raw) ? `<c r="${at}"><v>${toNumber(raw)}</v></c>` : `<c r="${at}" t="inlineStr"><is><t xml:space="preserve">${xml(raw)}</t></is></c>`;
      });
      return `<row r="${i + 1}">${cells.join("")}</row>`;
    })
    .join("");
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pack = "http://schemas.openxmlformats.org/package/2006";
  const files = {
    "[Content_Types].xml": `${head}<Types xmlns="${pack}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    "_rels/.rels": `${head}<Relationships xmlns="${pack}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${head}<Relationships xmlns="${pack}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/worksheets/sheet1.xml": `${head}<worksheet xmlns="${main}"><sheetData>${rows}</sheetData></worksheet>`,
  };
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
  return new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** The first table in some Markdown, or CSV if there's no table. */
export function sheetFrom(text: string): Sheet {
  const rows = text.split("\n").filter((l) => /^\s*\|.*\|\s*$/.test(l));
  if (rows.length < 2) return parseCsv(text.replace(/^```\w*\n|\n?```\s*$/g, "").trim());
  return rows
    .filter((l) => !/^[\s|:-]+$/.test(l))
    .map((l) => l.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|").replace(/\*\*|`/g, "").replace(/<br\s*\/?>/g, "\n")));
}
