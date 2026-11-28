import {
  PDFDocument,
  PDFHexString,
  StandardFonts,
  beginText,
  endText,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setFillingColor,
  setFontAndSize,
  setTextMatrix,
  showText,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import * as fontkit from "fontkit";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Locale } from "@/lib/language-catalog";
import { createTranslator, type Translations, type Translator } from "@/lib/language-shared";

/**
 * Shared low-level PDF layout primitives used by every generated document
 * (contract agreements, invoices, ...). Keeping this in one place means every
 * generated PDF automatically shares the same page size, margins, fonts and
 * text-flow behavior (page breaks, wrapping, labeled fields) without each
 * generator having to reimplement it.
 */

// A4 in points, with generous margins — this is meant to be printed, so it
// should look right on both A4 and US Letter without the content shifting.
export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;
export const MARGIN = 50;
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
export const TEXT_COLOR = rgb(0.12, 0.12, 0.16);
export const MUTED_COLOR = rgb(0.4, 0.42, 0.48);

export type Cursor = {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  font: PDFFont;
  bold: PDFFont;
  khmerFont: PDFFont | null;
  khmerBold: PDFFont | null;
  locale: Locale;
  t: Translator;
};

const KHMER_FONT_PATH = path.join(process.cwd(), "public", "fonts", "NotoSansKhmer.ttf");

type GposProcessorPrototype = {
  applyAnchor: (markRecord: { markAnchor?: unknown } | null, baseAnchor: unknown, baseGlyphIndex: number) => void;
  __nullAnchorSafe?: boolean;
};

/**
 * fontkit 2.x crashes ("Cannot read properties of null (reading 'xCoordinate')")
 * when a GPOS mark-attachment record has a NULL anchor — which the OpenType spec
 * allows, meaning "no attachment for this pair", and which HarfBuzz simply skips.
 * Noto Sans Khmer has such records for e.g. ៉ (U+17C9) in ម៉ោង / យ៉ាង, so without
 * this any Khmer text containing them fails to render. The processor class isn't
 * exported, so it's reached through a laid-out font and patched once to skip them.
 */
function patchFontkitNullAnchors(fontBytes: Buffer) {
  try {
    const probe = (fontkit as unknown as { create: (bytes: Buffer) => { layout: (text: string) => unknown } }).create(
      fontBytes
    );
    probe.layout("ក");
    const processor = (probe as unknown as { _layoutEngine?: { engine?: { GPOSProcessor?: object } } })._layoutEngine
      ?.engine?.GPOSProcessor;
    if (!processor) return;
    const proto = Object.getPrototypeOf(processor) as GposProcessorPrototype;
    if (proto.__nullAnchorSafe || typeof proto.applyAnchor !== "function") return;
    const applyAnchor = proto.applyAnchor;
    proto.applyAnchor = function (markRecord, baseAnchor, baseGlyphIndex) {
      if (!baseAnchor || !markRecord?.markAnchor) return;
      applyAnchor.call(this, markRecord, baseAnchor, baseGlyphIndex);
    };
    proto.__nullAnchorSafe = true;
  } catch {
    // Best effort: if fontkit's internals change, rendering behaves exactly as before.
  }
}

/**
 * Creates a document with Latin fonts and, when needed, embedded Khmer Unicode
 * fonts — always for the Khmer UI locale, or on request (`embedKhmer`) for
 * documents whose own content contains Khmer script, e.g. a bilingual contract.
 */
export async function createPdfCursor(
  locale: Locale = "en",
  translations: Translations = {},
  opts: { embedKhmer?: boolean } = {}
): Promise<Cursor> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let khmerFont: PDFFont | null = null;
  let khmerBold: PDFFont | null = null;
  if (locale === "km" || opts.embedKhmer) {
    doc.registerFontkit(fontkit);
    const fontBytes = await readFile(KHMER_FONT_PATH);
    patchFontkitNullAnchors(fontBytes);
    khmerFont = await doc.embedFont(fontBytes, { subset: false });
    khmerBold = khmerFont;
  }
  return {
    doc,
    page: doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]),
    y: PAGE_HEIGHT - MARGIN,
    font,
    bold,
    khmerFont,
    khmerBold,
    locale,
    t: createTranslator(locale, translations),
  };
}

const KHMER_RE = /[\u1780-\u17ff]/;

export function containsKhmer(text: string): boolean {
  return KHMER_RE.test(text);
}

// ---------------------------------------------------------------------------
// Shaped text (complex scripts such as Khmer)
// ---------------------------------------------------------------------------

type ShapedRun = {
  glyphs: { id: number }[];
  positions: { xAdvance: number; xOffset: number; yOffset: number }[];
};
type ShapingFont = { layout: (text: string) => ShapedRun; unitsPerEm: number };

/** The fontkit font behind an embedded TrueType font; null for the standard (Helvetica) faces. */
function shapingFontOf(font: PDFFont): ShapingFont | null {
  const shaping = (font as unknown as { embedder?: { font?: Partial<ShapingFont> } }).embedder?.font;
  return shaping && typeof shaping.layout === "function" && typeof shaping.unitsPerEm === "number"
    ? (shaping as ShapingFont)
    : null;
}

/** Text width in points, using the shaped advances for embedded TrueType fonts. */
export function measureText(font: PDFFont, text: string, size: number): number {
  const shaping = shapingFontOf(font);
  if (!shaping) return font.widthOfTextAtSize(text, size);
  const { positions } = shaping.layout(text);
  return (positions.reduce((sum, position) => sum + position.xAdvance, 0) * size) / shaping.unitsPerEm;
}

/**
 * Draws one single-font run of text. pdf-lib's own `drawText` re-encodes the
 * shaped glyphs but drops their GPOS positions, which visibly breaks Khmer
 * (detached subscript consonants and vowel signs, wrong spacing). For embedded
 * TrueType fonts each shaped glyph is therefore placed explicitly.
 */
export function drawTextRun(
  page: PDFPage,
  text: string,
  opts: { x: number; y: number; size: number; font: PDFFont; color: ReturnType<typeof rgb> }
) {
  const shaping = shapingFontOf(opts.font);
  if (!shaping) {
    page.drawText(text, opts);
    return;
  }
  const { glyphs, positions } = shaping.layout(text);
  const scale = opts.size / shaping.unitsPerEm;
  const fontKey = page.node.newFontDictionary(opts.font.name, opts.font.ref);
  const operators = [pushGraphicsState(), beginText(), setFillingColor(opts.color), setFontAndSize(fontKey, opts.size)];
  let penX = 0;
  glyphs.forEach((glyph, index) => {
    const position = positions[index];
    operators.push(
      setTextMatrix(1, 0, 0, 1, opts.x + (penX + position.xOffset) * scale, opts.y + position.yOffset * scale),
      // Non-subset CID fonts use Identity encoding: the code is the glyph id itself.
      showText(PDFHexString.of(glyph.id.toString(16).padStart(4, "0")))
    );
    penX += position.xAdvance;
  });
  operators.push(endText(), popGraphicsState());
  page.pushOperators(...operators);
}

/**
 * Picks the font that can actually render `text`: the embedded Khmer face when
 * the string contains Khmer script (and that face was loaded for this
 * document), otherwise the standard Latin one.
 */
export function selectFont(cursor: Cursor, text: string, bold: boolean) {
  if (KHMER_RE.test(text) && cursor.khmerFont && cursor.khmerBold) {
    return bold ? cursor.khmerBold : cursor.khmerFont;
  }
  return bold ? cursor.bold : cursor.font;
}

/**
 * Makes text safe to draw with the standard Helvetica fonts, which can only
 * encode WinAnsi characters — anything outside it (e.g. Khmer text in a
 * document generated without the Khmer face) would otherwise throw while
 * saving. Common typographic punctuation is mapped to its ASCII equivalent;
 * anything still unsupported is dropped.
 */
export function winAnsiSafe(text: string, fallback = "-"): string {
  const normalized = text
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u00A0\u2007\u202F]/g, " ");
  const kept = Array.from(normalized)
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  return kept || fallback;
}

export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const isKhmer = KHMER_RE.test(text);
  const words = isKhmer
    ? Array.from(new Intl.Segmenter("km", { granularity: "word" }).segment(text), ({ segment }) => segment)
    : text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const attempt = current ? `${current}${isKhmer ? "" : " "}${word}` : word;
    if (current && measureText(font, attempt, size) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = attempt;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function newPage(cursor: Cursor) {
  cursor.page = cursor.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  cursor.y = PAGE_HEIGHT - MARGIN;
}

export function ensureSpace(cursor: Cursor, needed: number) {
  if (cursor.y - needed < MARGIN + 15) {
    newPage(cursor);
  }
}

export function drawParagraph(
  cursor: Cursor,
  text: string,
  opts: { size?: number; bold?: boolean; center?: boolean; color?: ReturnType<typeof rgb>; gapAfter?: number } = {}
) {
  const size = opts.size ?? 10.5;
  const font = selectFont(cursor, text, Boolean(opts.bold));
  const lines = wrapText(text, font, size, CONTENT_WIDTH);
  const lineHeight = size * 1.4;
  for (const line of lines) {
    ensureSpace(cursor, lineHeight);
    const width = measureText(font, line, size);
    const x = opts.center ? (PAGE_WIDTH - width) / 2 : MARGIN;
    drawTextRun(cursor.page, line, { x, y: cursor.y, size, font, color: opts.color ?? TEXT_COLOR });
    cursor.y -= lineHeight;
  }
  cursor.y -= opts.gapAfter ?? 4;
}

export function drawSectionHeading(cursor: Cursor, text: string) {
  ensureSpace(cursor, 30);
  cursor.y -= 8;
  drawParagraph(cursor, text, { size: 12, bold: true, gapAfter: 6 });
}

/** Draws a bold `Label: ` followed by a (possibly wrapped) value, starting at the left margin. */
export function drawField(cursor: Cursor, label: string, value: string, opts: { x?: number; width?: number } = {}) {
  const size = 10;
  const lineHeight = size * 1.45;
  const x = opts.x ?? MARGIN;
  const width = opts.width ?? CONTENT_WIDTH;
  const labelText = `${label}: `;
  const labelFont = selectFont(cursor, labelText, true);
  const valueText = value || "—";
  const valueFont = selectFont(cursor, valueText, false);
  const labelWidth = measureText(labelFont, labelText, size);
  const valueLines = wrapText(valueText, valueFont, size, Math.max(60, width - labelWidth));

  ensureSpace(cursor, lineHeight);
  drawTextRun(cursor.page, labelText, { x, y: cursor.y, size, font: labelFont, color: MUTED_COLOR });
  drawTextRun(cursor.page, valueLines[0] ?? "—", {
    x: x + labelWidth,
    y: cursor.y,
    size,
    font: valueFont,
    color: TEXT_COLOR,
  });
  cursor.y -= lineHeight;

  for (let i = 1; i < valueLines.length; i++) {
    ensureSpace(cursor, lineHeight);
    drawTextRun(cursor.page, valueLines[i], { x: x + labelWidth, y: cursor.y, size, font: valueFont, color: TEXT_COLOR });
    cursor.y -= lineHeight;
  }
}

// ---------------------------------------------------------------------------
// Rich text: inline **bold** and mixed Khmer/Latin script within one paragraph
// ---------------------------------------------------------------------------

/**
 * Characters drawn with the Khmer face. The bundled Khmer font has no Latin
 * letters, digits or "$", so mixed lines (a Khmer sentence containing a name,
 * ID number or amount) must switch fonts per run rather than per line.
 */
const KHMER_CHAR_RE = /[\u1780-\u17ff\u19e0-\u19ff\u200b-\u200d]/;
const WHITESPACE_RE = /\s/;
const khmerWordSegmenter = new Intl.Segmenter("km", { granularity: "word" });
const latinCharsetCache = new WeakMap<PDFFont, Set<number>>();

type RichToken = { text: string; bold: boolean; khmer: boolean; space: boolean; canBreakBefore: boolean };

function splitInlineBold(text: string): { text: string; bold: boolean }[] {
  const parts = text.split("**");
  if (parts.length % 2 === 0) {
    // An odd number of markers: the unmatched last one is kept as literal text.
    const last = parts.pop() ?? "";
    parts[parts.length - 1] += `**${last}`;
  }
  return parts.map((part, index) => ({ text: part, bold: index % 2 === 1 })).filter((segment) => segment.text);
}

function tokenizeRichText(text: string, boldAll: boolean): RichToken[] {
  const tokens: RichToken[] = [];
  for (const segment of splitInlineBold(text)) {
    const bold = boldAll || segment.bold;
    // Same-script runs; whitespace sticks to the run it follows.
    const runs: { text: string; khmer: boolean }[] = [];
    for (const char of Array.from(segment.text)) {
      const khmer = KHMER_CHAR_RE.test(char);
      const last = runs[runs.length - 1];
      if (last && (last.khmer === khmer || WHITESPACE_RE.test(char))) last.text += char;
      else runs.push({ text: char, khmer });
    }
    for (const run of runs) {
      const pieces = run.khmer
        ? Array.from(khmerWordSegmenter.segment(run.text), ({ segment: piece }) => piece)
        : run.text.split(/(\s+)/).filter(Boolean);
      pieces.forEach((piece, index) => {
        const space = /^\s+$/.test(piece);
        const previous = tokens[tokens.length - 1];
        // Lines may break at whitespace and between Khmer words, but never where
        // two scripts touch without a space (e.g. "ភាគី(ខ)").
        const canBreakBefore = !previous || space || previous.space || (run.khmer && index > 0);
        tokens.push({ text: piece, bold, khmer: run.khmer, space, canBreakBefore });
      });
    }
  }
  return tokens;
}

/** Keeps only characters the standard (WinAnsi) Helvetica faces can encode. */
function latinSafe(font: PDFFont, text: string): string {
  let charset = latinCharsetCache.get(font);
  if (!charset) {
    charset = new Set(font.getCharacterSet());
    latinCharsetCache.set(font, charset);
  }
  return Array.from(text)
    .map((char) => {
      if (charset.has(char.codePointAt(0) ?? 0)) return char;
      return WHITESPACE_RE.test(char) ? " " : "";
    })
    .join("");
}

type MeasuredToken = RichToken & { font: PDFFont; width: number };
type TextChunk = { text: string; font: PDFFont; fakeBold: boolean; width: number };

function measureRichTokens(cursor: Cursor, text: string, bold: boolean, size: number): MeasuredToken[] {
  return tokenizeRichText(text, bold)
    .map((token) => {
      const font = token.khmer
        ? token.bold
          ? cursor.khmerBold
          : cursor.khmerFont
        : token.bold
          ? cursor.bold
          : cursor.font;
      const value = font ? (token.khmer ? token.text : latinSafe(font, token.text)) : "";
      return { ...token, text: value, font, width: font && value ? measureText(font, value, size) : 0 };
    })
    .filter((token): token is MeasuredToken => Boolean(token.font && token.text));
}

/** Merges consecutive same-font tokens so each script run is shaped (and drawn) as a whole. */
function toTextChunks(cursor: Cursor, tokens: MeasuredToken[], size: number): TextChunk[] {
  const chunks: TextChunk[] = [];
  for (const token of tokens) {
    const fakeBold = token.khmer && token.bold && cursor.khmerBold === cursor.khmerFont;
    const last = chunks[chunks.length - 1];
    if (last && last.font === token.font && last.fakeBold === fakeBold) last.text += token.text;
    else chunks.push({ text: token.text, font: token.font, fakeBold, width: 0 });
  }
  for (const chunk of chunks) chunk.width = measureText(chunk.font, chunk.text, size);
  return chunks;
}

function drawTextChunks(page: PDFPage, chunks: TextChunk[], x: number, y: number, size: number, color: ReturnType<typeof rgb>) {
  let penX = x;
  for (const chunk of chunks) {
    drawTextRun(page, chunk.text, { x: penX, y, size, font: chunk.font, color });
    if (chunk.fakeBold) drawTextRun(page, chunk.text, { x: penX + size * 0.035, y, size, font: chunk.font, color });
    penX += chunk.width;
  }
}

/** Draws a single unwrapped line that may mix Khmer and Latin script, on any page. */
export function drawMixedLine(
  cursor: Cursor,
  page: PDFPage,
  text: string,
  opts: { x: number; y: number; size: number; color: ReturnType<typeof rgb>; bold?: boolean }
) {
  const chunks = toTextChunks(cursor, measureRichTokens(cursor, text, Boolean(opts.bold), opts.size), opts.size);
  drawTextChunks(page, chunks, opts.x, opts.y, opts.size, opts.color);
}

/**
 * Draws a wrapped paragraph that may mix Khmer and Latin script and contain
 * `**bold**` spans. Each script run gets the font that can render it; Khmer bold
 * is simulated (no bold Khmer face is bundled) by overprinting with a tiny offset.
 */
export function drawRichText(
  cursor: Cursor,
  text: string,
  opts: {
    size?: number;
    bold?: boolean;
    center?: boolean;
    color?: ReturnType<typeof rgb>;
    gapAfter?: number;
    /** Left indent in points, relative to the page margin. */
    indent?: number;
    /** Maximum line width; defaults to the rest of the content area after the indent. */
    width?: number;
    /** Marker drawn in the indent before the first line, e.g. "•". */
    bullet?: string;
  } = {}
) {
  const size = opts.size ?? 10.5;
  const indent = opts.indent ?? 0;
  const left = MARGIN + indent;
  const maxWidth = opts.width ?? CONTENT_WIDTH - indent;
  const color = opts.color ?? TEXT_COLOR;

  const units: MeasuredToken[][] = [];
  for (const token of measureRichTokens(cursor, text, Boolean(opts.bold), size)) {
    if (token.canBreakBefore || units.length === 0) units.push([token]);
    else units[units.length - 1].push(token);
  }

  const lines: MeasuredToken[][] = [];
  let line: MeasuredToken[] = [];
  let lineWidth = 0;
  const pushLine = () => {
    while (line.length > 0 && line[line.length - 1].space) line.pop();
    if (line.length > 0) lines.push(line);
    line = [];
    lineWidth = 0;
  };
  for (const unit of units) {
    const unitWidth = unit.reduce((sum, token) => sum + token.width, 0);
    const isSpace = unit.every((token) => token.space);
    if (line.length === 0 && isSpace) continue;
    if (line.length > 0 && !isSpace && lineWidth + unitWidth > maxWidth) pushLine();
    line.push(...unit);
    lineWidth += unitWidth;
  }
  pushLine();

  lines.forEach((lineTokens, lineIndex) => {
    const chunks = toTextChunks(cursor, lineTokens, size);
    const total = chunks.reduce((sum, chunk) => sum + chunk.width, 0);
    // Khmer stacks vowels and subscript consonants above/below the line.
    const lineHeight = size * (lineTokens.some((token) => token.khmer) ? 1.65 : 1.4);

    ensureSpace(cursor, lineHeight);
    if (opts.bullet && lineIndex === 0) {
      cursor.page.drawText(latinSafe(cursor.font, opts.bullet), { x: left - 11, y: cursor.y, size, font: cursor.font, color });
    }
    drawTextChunks(cursor.page, chunks, opts.center ? left + (maxWidth - total) / 2 : left, cursor.y, size, color);
    cursor.y -= lineHeight;
  });
  cursor.y -= opts.gapAfter ?? 4;
}

export function formatDate(date: Date, locale: Locale = "en"): string {
  return date.toLocaleDateString(locale === "km" ? "km-KH" : "en-US", { year: "numeric", month: "long", day: "numeric" });
}

/** Draws a footer line (e.g. document id/date/page number) at a fixed position on every page. */
export function drawFooters(cursor: Cursor, label: string) {
  const pages = cursor.doc.getPages();
  pages.forEach((page, index) => {
    const text = `${label} · ${cursor.t("Page {current} of {total}", { current: index + 1, total: pages.length })}`;
    drawMixedLine(cursor, page, text, { x: MARGIN, y: 28, size: 7.5, color: MUTED_COLOR });
  });
}
