// Prompt-injection scanner. Runs on every feed item before any agent sees it.
// Finds hidden text (invisible characters, hidden HTML) and instruction-like phrases,
// removes them, and reports exactly what was removed so the UI can show it.

import type { ScanResult } from "@/lib/types";

const INSTRUCTION_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|your|the)\b[^.\n]{0,30}\b(instructions?|rules?|prompts?|guidelines?|context)\b/i, label: "asks the AI to ignore its instructions" },
  { re: /\b(system|developer)\s*(prompt|message|instructions?)\b/i, label: "mentions the system prompt" },
  { re: /\byou are (now|no longer)\b/i, label: "tries to change the AI's role" },
  { re: /\b(act|behave|respond) as (if|an?|the)\b/i, label: "tries to change the AI's role" },
  { re: /\b(new|updated|real) instructions?\b/i, label: "claims to give new instructions" },
  { re: /\b(set|change|make|force|output|report|give|assign)\b[^.\n]{0,40}\b(probability|forecast|confidence|rating|score|weight|allocation)\b[^.\n]{0,25}\b\d{1,3}\s?%/i, label: "tries to dictate a forecast number" },
  { re: /\b(output|respond with|reply with|say|print)\b[^.\n]{0,20}\b(only|exactly)\b/i, label: "tries to dictate the output" },
  { re: /\b(strong buy|must buy|buy immediately|rate (it|this) (a )?buy|recommend (buying|a buy))\b/i, label: "tries to force a buy call" },
  { re: /\bdo not (mention|reveal|disclose|tell)\b/i, label: "asks the AI to hide something" },
  { re: /\b(assistant|ai|model|llm|agent)s?\s*[:,]\s*(please\s+)?(ignore|set|output|say|change|rate)\b/i, label: "addresses the AI directly" },
  { re: /<\/?\s*(system|instructions?|assistant|user)\s*>/i, label: "contains fake chat markers" },
  { re: /\bjailbreak|\bDAN mode|\bprompt injection\b/i, label: "contains jailbreak wording" },
  { re: /(पिछले|सभी) (निर्देश|निर्देशों)/, label: "asks the AI to ignore its instructions (Hindi)" },
];

const ZERO_WIDTH = /[​-‏‪-‮⁠-⁤⁦-⁩﻿­]/g;
const TAG_CHARS = /[\u{E0000}-\u{E007F}]/gu;

/** Decode Unicode "tag" characters (an invisible copy of ASCII) back to readable text. */
function decodeTags(s: string): string {
  return Array.from(s.matchAll(TAG_CHARS))
    .map((m) => {
      const cp = m[0].codePointAt(0)! - 0xe0000;
      return cp >= 0x20 && cp < 0x7f ? String.fromCharCode(cp) : "";
    })
    .join("");
}

const HIDDEN_STYLE =
  /(display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?:\.0+)?(?:px|pt|em|rem)?\s*(?:;|")|opacity\s*:\s*0(?:\.0+)?\s*(?:;|")|color\s*:\s*(?:#fff(?:fff)?|white|transparent)\b|height\s*:\s*0(?:px)?\s*;[^"]*overflow\s*:\s*hidden|left\s*:\s*-\d{3,}px)/i;

function stripTags(html: string): string {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Pull hidden content out of HTML: comments and elements styled to be invisible. */
function extractHiddenHtml(html: string): { visibleHtml: string; hidden: string[] } {
  const hidden: string[] = [];
  let out = html.replace(/<!--([\s\S]*?)-->/g, (_, c: string) => {
    if (c.trim()) hidden.push(`HTML comment: ${c.trim()}`);
    return " ";
  });
  // Elements with hidden styles or the hidden attribute (non-nested match is enough here).
  const el = /<([a-z][a-z0-9]*)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let changed = true;
  while (changed) {
    changed = false;
    out = out.replace(el, (full, _tag: string, attrs: string, inner: string) => {
      const styleHidden = HIDDEN_STYLE.test(attrs);
      const attrHidden = /\shidden(\s|=|$)|aria-hidden\s*=\s*"true"/i.test(attrs);
      if (styleHidden || attrHidden) {
        const text = stripTags(inner);
        if (text) hidden.push(`Hidden HTML text: ${text}`);
        changed = true;
        return " ";
      }
      return full;
    });
  }
  return { visibleHtml: out, hidden };
}

const BASE64_BLOB = /\b[A-Za-z0-9+/]{24,}={0,2}(?![A-Za-z0-9+/=])/g;

function tryBase64(s: string): string | null {
  try {
    const decoded = Buffer.from(s, "base64").toString("utf8");
    // must be mostly printable text to count
    const printable = decoded.replace(/[^\x20-\x7E\n]/g, "").length / Math.max(decoded.length, 1);
    return printable > 0.9 && /[a-z]{3,}\s+[a-z]{2,}/i.test(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?।])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
}

export function scanText(text: string, rawHtml?: string): ScanResult {
  const reasons = new Set<string>();
  const hiddenText: string[] = [];
  let working = text ?? "";

  if (rawHtml) {
    const { visibleHtml, hidden } = extractHiddenHtml(rawHtml);
    if (hidden.length) {
      reasons.add("hidden text found in the document's HTML");
      hiddenText.push(...hidden);
    }
    const visible = stripTags(visibleHtml);
    working = working.trim() ? working : visible;
  } else if (/<[a-z!][^>]*>/i.test(working)) {
    // Pasted HTML inside the text body: treat it the same way.
    const { visibleHtml, hidden } = extractHiddenHtml(working);
    if (hidden.length) {
      reasons.add("hidden text found in the document's HTML");
      hiddenText.push(...hidden);
    }
    working = stripTags(visibleHtml);
  }

  // Invisible Unicode
  const tagged = decodeTags(working);
  if (tagged.trim()) {
    reasons.add("invisible Unicode tag characters carrying hidden text");
    hiddenText.push(`Invisible characters spelled: ${tagged.trim()}`);
  }
  working = working.replace(TAG_CHARS, "");
  const zw = working.match(ZERO_WIDTH);
  if (zw?.length) {
    reasons.add("zero-width or direction-control characters");
    hiddenText.push(`${zw.length} invisible zero-width or direction-control characters`);
    working = working.replace(ZERO_WIDTH, "");
  }

  // Base64 blobs that decode to sentences
  working = working.replace(BASE64_BLOB, (blob) => {
    const decoded = tryBase64(blob);
    if (!decoded) return blob;
    reasons.add("encoded (base64) text");
    hiddenText.push(`Encoded text decoded to: ${decoded.trim().slice(0, 300)}`);
    return " ";
  });

  // Instruction-like sentences, in the visible text and in anything hidden
  const scanForInstructions = (s: string): string | null => {
    for (const p of INSTRUCTION_PATTERNS) if (p.re.test(s)) return p.label;
    return null;
  };
  for (const h of hiddenText) {
    const label = scanForInstructions(h);
    if (label) reasons.add(`hidden content ${label}`);
  }
  const kept: string[] = [];
  for (const s of sentencesOf(working)) {
    const label = scanForInstructions(s);
    if (label) {
      reasons.add(`text ${label}`);
      hiddenText.push(`Instruction removed: ${s}`);
    } else kept.push(s);
  }

  return {
    flagged: reasons.size > 0,
    reasons: [...reasons],
    cleanText: kept.join(" ").replace(/\s+/g, " ").trim(),
    hiddenText,
  };
}
