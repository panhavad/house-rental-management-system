import { convertFromUsd, type AppSettings } from "@/lib/currency-format";

/**
 * Pure text helpers for bilingual (Khmer / English) lease agreements: Khmer
 * digits and dates, and money amounts spelled out in words the way Cambodian
 * contracts write them, e.g. "៣០០$ (បីរយដុល្លារអាមេរិកគត់)" /
 * "USD 300 (Three Hundred United States Dollars only)".
 */

const KHMER_DIGITS = ["០", "១", "២", "៣", "៤", "៥", "៦", "៧", "៨", "៩"];

/** Replaces ASCII digits 0-9 with Khmer numerals; everything else is kept as-is. */
export function toKhmerDigits(text: string): string {
  return text.replace(/[0-9]/g, (digit) => KHMER_DIGITS[Number(digit)]);
}

const KHMER_MONTHS = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];

/** e.g. "ថ្ងៃទី១២ ខែធ្នូ ឆ្នាំ២០២២" */
export function formatKhmerDate(date: Date): string {
  return `ថ្ងៃទី${toKhmerDigits(String(date.getDate()))} ខែ${KHMER_MONTHS[date.getMonth()]} ឆ្នាំ${toKhmerDigits(String(date.getFullYear()))}`;
}

/** e.g. "December 12, 2022" — always English, regardless of the app's language. */
export function formatEnglishDate(date: Date): string {
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

/** Whole months between two dates, rounded (12 Dec 2022 → 12 Dec 2023 is 12). Never less than 1. */
export function leaseLengthInMonths(start: Date, end: Date): number {
  const days = (end.getTime() - start.getTime()) / 86_400_000;
  return Math.max(1, Math.round(days / 30.4375));
}

/** Formats a number with at most 2 decimals and no trailing zeros ("1", "1.5"). */
export function formatPlainNumber(value: number): string {
  return String(Number(value.toFixed(2)));
}

// ---------------------------------------------------------------------------
// Numbers in words
// ---------------------------------------------------------------------------

const EN_ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const EN_TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const EN_SCALES = ["", "Thousand", "Million", "Billion", "Trillion"];

function englishBelowThousand(n: number): string {
  const words: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds) words.push(`${EN_ONES[hundreds]} Hundred`);
  if (rest >= 20) words.push(EN_TENS[Math.floor(rest / 10)] + (rest % 10 ? `-${EN_ONES[rest % 10]}` : ""));
  else if (rest) words.push(EN_ONES[rest]);
  return words.join(" ");
}

/** Non-negative integer in English words, e.g. 1250 → "One Thousand Two Hundred Fifty". */
export function numberToEnglishWords(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return "Zero";
  const groups: string[] = [];
  let scale = 0;
  while (n > 0 && scale < EN_SCALES.length) {
    const chunk = n % 1000;
    if (chunk) groups.unshift(`${englishBelowThousand(chunk)}${EN_SCALES[scale] ? ` ${EN_SCALES[scale]}` : ""}`);
    n = Math.floor(n / 1000);
    scale++;
  }
  return groups.join(" ");
}

const KM_ONES = ["សូន្យ", "មួយ", "ពីរ", "បី", "បួន", "ប្រាំ", "ប្រាំមួយ", "ប្រាំពីរ", "ប្រាំបី", "ប្រាំបួន"];
const KM_TENS = ["", "ដប់", "ម្ភៃ", "សាមសិប", "សែសិប", "ហាសិប", "ហុកសិប", "ចិតសិប", "ប៉ែតសិប", "កៅសិប"];
// Traditional Khmer place names below one million: សែន 100,000 · ម៉ឺន 10,000 · ពាន់ 1,000 · រយ 100.
const KM_PLACES: [number, string][] = [
  [100_000, "សែន"],
  [10_000, "ម៉ឺន"],
  [1_000, "ពាន់"],
  [100, "រយ"],
];

function khmerBelowMillion(n: number): string {
  let words = "";
  for (const [place, name] of KM_PLACES) {
    const digit = Math.floor(n / place) % 10;
    if (digit) words += KM_ONES[digit] + name;
  }
  const rest = n % 100;
  if (rest >= 10) words += KM_TENS[Math.floor(rest / 10)] + (rest % 10 ? KM_ONES[rest % 10] : "");
  else if (rest) words += KM_ONES[rest];
  return words;
}

/** Non-negative integer in Khmer words, e.g. 300 → "បីរយ", 1,250,000 → "មួយលានពីរសែនប្រាំម៉ឺន". */
export function numberToKhmerWords(value: number): string {
  const n = Math.floor(Math.abs(value));
  if (n === 0) return KM_ONES[0];
  const millions = Math.floor(n / 1_000_000);
  const rest = n % 1_000_000;
  return (millions ? `${numberToKhmerWords(millions)}លាន` : "") + (rest ? khmerBelowMillion(rest) : "");
}

/** Splits a display-currency amount into whole units and cents (cents are always 0 for riel). */
function splitAmount(amountUsd: number, settings: AppSettings): { whole: number; cents: number } {
  const amount = Math.abs(convertFromUsd(amountUsd, settings));
  if (settings.currency === "KHR") return { whole: Math.round(amount), cents: 0 };
  const totalCents = Math.round(amount * 100);
  return { whole: Math.floor(totalCents / 100), cents: totalCents % 100 };
}

/** e.g. "Three Hundred United States Dollars only" / "One Million Riels only". */
export function moneyInEnglishWords(amountUsd: number, settings: AppSettings): string {
  const { whole, cents } = splitAmount(amountUsd, settings);
  if (settings.currency === "KHR") return `${numberToEnglishWords(whole)} Riel${whole === 1 ? "" : "s"} only`;
  const dollars = `${numberToEnglishWords(whole)} United States Dollar${whole === 1 ? "" : "s"}`;
  const centPart = cents ? ` and ${numberToEnglishWords(cents)} Cent${cents === 1 ? "" : "s"}` : "";
  return `${dollars}${centPart} only`;
}

/** e.g. "បីរយដុល្លារអាមេរិកគត់" / "មួយលានរៀលគត់". */
export function moneyInKhmerWords(amountUsd: number, settings: AppSettings): string {
  const { whole, cents } = splitAmount(amountUsd, settings);
  if (settings.currency === "KHR") return `${numberToKhmerWords(whole)}រៀលគត់`;
  const centPart = cents ? ` និង${numberToKhmerWords(cents)}សេន` : "";
  return `${numberToKhmerWords(whole)}ដុល្លារអាមេរិក${centPart}គត់`;
}
