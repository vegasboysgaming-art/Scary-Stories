import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { slidesFrom, toDocx, toPptx } from "@/lib/export";
import { allowance, filmCredits, until, usedUp, creditCost, eligible, hasFeature, rankFor } from "@/lib/plans";
import { bundle, filesIn, resolvePath, wordsIn } from "@/lib/project";
import { parseCsv, sheetFrom, toCsv, toXlsx, valueOf } from "@/lib/sheet";
import type { MediaModelOption } from "@/lib/types";

const unzip = async (b: Blob) => Object.fromEntries(Object.entries(unzipSync(new Uint8Array(await b.arrayBuffer()))).map(([k, v]) => [k, strFromU8(v)]));

describe("spreadsheets", () => {
  const sheet = [["Item", "Cost"], ["Rent", "1,200"], ["Food", "300.50"], ["Total", "=SUM(B2:B3)"], ["Tax", "=ROUND(B4*20%, 1)"], ["Loop", "=B6"], ["Bad", "=A1*2"], ["Odd", "=-2^2+(1+2)*3/2"]];
  it("works out formulas", () => {
    expect(valueOf(sheet, 3, 1)).toBe("1500.5");
    expect(valueOf(sheet, 4, 1)).toBe("300.1");
    expect(valueOf([["=AVERAGE(1,2,6)", "=MAX(A1,2)"]], 0, 1)).toBe("3");
  });
  it("says so when a formula can't work, and never runs code", () => {
    expect(valueOf(sheet, 5, 1)).toBe("#LOOP");
    expect(valueOf(sheet, 6, 1)).toBe("#ERROR");
    for (const f of ["=constructor(1)", "=process.exit()", "=1/0", "=SUM(", "=1 2"]) expect(valueOf([[f]], 0, 0), f).toBe("#ERROR");
  });
  it("reads and writes CSV", () => {
    expect(parseCsv('a,"b ""q"", c"\r\n1,"two\nlines"\n')).toEqual([["a", 'b "q", c'], ["1", "two\nlines"]]);
    expect(toCsv([["a,b", '=1+1', "@cmd", "-5"]])).toBe(`"a,b",2,'@cmd,-5`);
  });
  it("reads a table from a reply", () => expect(sheetFrom("Here you go:\n\n| A | B |\n|---|---|\n| 1 | **x** |\n")).toEqual([["A", "B"], ["1", "x"]]));
  it("makes a real workbook that keeps formulas", async () => {
    const files = await unzip(await toXlsx(sheet.slice(0, 5)));
    expect(files["xl/worksheets/sheet1.xml"]).toContain('<c r="B4"><f>SUM(B2:B3)</f><v>1500.5</v></c>');
    const { readSheet } = await import("read-excel-file/node");
    const rows = await readSheet(Buffer.from(await (await toXlsx(sheet.slice(0, 5))).arrayBuffer()));
    expect(rows[1]).toEqual(["Rent", 1200]);
  });
});

describe("document exports", () => {
  const md = "# Plan\n\nHello **bold** and [link](https://example.com).\n\n## Steps\n\n1. One\n2. Two\n   - deeper\n\n| A | B |\n|---|---|\n| 1 | 2 |\n";
  it("makes a Word file with headings, lists and tables", async () => {
    const xml = (await unzip(await toDocx(md, "Plan")))["word/document.xml"];
    for (const part of ["Heading1", "bold", "<w:tbl>", "<w:numPr>", "deeper"]) expect(xml).toContain(part);
  });
  it("makes a slide for each heading", async () => {
    expect(slidesFrom(md).map((s) => [s.title, s.points.length, Boolean(s.table)])).toEqual([["Plan", 1, false], ["Steps", 3, false], ["Steps", 0, true]]);
    const files = await unzip(await toPptx(md, "Plan"));
    expect(Object.keys(files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))).toHaveLength(3);
  });
});

describe("code projects", () => {
  it("finds files in a reply", () => {
    const reply = "Done.\n\n```html path=index.html\n<h1>Hi</h1>\n```\n\nAnd\n\n````md path=../../README.md\n```\nx\n```\n````\n\n```js\nnot a file\n```";
    expect(filesIn(reply)).toEqual({ "index.html": "<h1>Hi</h1>\n", "README.md": "```\nx\n```\n" });
    expect(wordsIn(reply)).toContain("not a file");
    expect(wordsIn(reply)).not.toContain("<h1>");
    expect(wordsIn("Ok\n```js path=a.js\nhalf writ")).toBe("Ok\n*a.js*");
  });
  it("joins files into one page", () => {
    const html = bundle({ "index.html": '<html><head><link rel="stylesheet" href="./s.css"></head><body><script type="module" src="js/a.js"></script></body></html>', "s.css": "b{color:red}", "js/a.js": 'import { x } from "./b.js"; x()', "js/b.js": "export const x = 1" });
    expect(html).toContain("<style>b{color:red}</style>");
    expect(html).toContain('"app/js/b.js":"data:text/javascript');
    expect(decodeURIComponent(html)).toContain('from "app/js/b.js"');
    expect(resolvePath("a/b.js", "../../../c.js")).toBe("c.js");
    expect(resolvePath("a.js", "https://x.com/y.js")).toBeNull();
  });
});

describe("plans", () => {
  const model = { id: "m", rank: 1, settingRanks: { "4K": 3, "10": 2 }, credits: 10, factors: { "4K": 2 }, unit: "second", ready: true, sort: 1, kind: "video", tasks: ["text_to_video"], options: {} } as unknown as MediaModelOption;
  it("raises the plan for bigger and longer settings", () => {
    expect(rankFor(model)).toBe(1);
    expect(rankFor(model, { resolution: "4K" })).toBe(3);
    expect(rankFor(model, { duration: 5 })).toBe(1);
    expect(rankFor(model, { duration: 12 })).toBe(2);
  });
  it("keeps locked models and tools from lower plans", () => {
    expect(eligible([model], "text_to_video", { rank: 0, features: [] })).toHaveLength(0);
    expect(eligible([model], "text_to_video", { rank: 1, features: [] })).toHaveLength(1);
    expect(hasFeature({ rank: 3, features: [] }, "music")).toBe(false);
  });
  it("prices by length and setting", () => expect(creditCost(model, { duration: 5, resolution: "4K" })).toBe(100));
});

describe("usage limits", () => {
  const hour = 3_600_000;
  const at = (ms: number) => new Date(Date.now() + ms).toISOString();
  it("says when a limit resets", () => {
    const now = Date.parse("2027-01-01T00:00:00Z");
    expect(until("2027-01-01T02:05:00Z", now)).toBe("2 hours 5 minutes");
    expect(until("2027-01-01T05:00:00Z", now)).toBe("5 hours");
    expect(until("2027-01-04T01:30:00Z", now)).toBe("3 days 1 hour");
    expect(until("2026-12-31T23:00:00Z", now)).toBe("1 minute");
  });
  it("names the limit that keeps someone waiting, and lets films run past a session", () => {
    const limits = [{ id: "session", used: 300, limit: 300, resets: at(2 * hour) }, { id: "week", used: 400, limit: 600, resets: at(90 * hour) }];
    expect(usedUp({ limits } as never)).toMatch(/5-hour limit. It resets in 2 hours/);
    expect(filmCredits({ limits } as never)).toBe(200);
    expect(filmCredits({ limits: [] } as never)).toBe(Infinity);
    limits[1].used = 600;
    expect(usedUp({ limits } as never)).toMatch(/weekly limit/);
  });
  it("describes an allowance", () => {
    expect(allowance({ session_credits: 300, week_credits: 6000, credits: null })).toBe("300 credits every 5 hours, up to 6,000 a week");
    expect(allowance({ session_credits: null, week_credits: null, credits: 150 })).toBe("150 credits a month");
    expect(allowance({ session_credits: null, week_credits: null, credits: null })).toBe("No credit limit");
  });
});
