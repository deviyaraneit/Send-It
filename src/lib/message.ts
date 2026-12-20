import type { AppSettings } from "./types";

export const DEFAULT_SETTINGS: AppSettings = {
  app_name: "DR Connect",
  public_name: "Dr. Deviya Rane",
  behind_threshold: 50,
  message_template: "Hi {name},\n\n{caption}\n\n{image_url}",
  stop_line: "",
};

export interface MessageVariables {
  name: string;
  member: string;
  caption: string;
  image_url: string;
  stop_line?: string;
}

export function buildImagePageUrl(baseUrl: string, imageSlug: string): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  return `${cleanBase}/i/${encodeURIComponent(imageSlug)}`;
}

const DOUBLE_STARS = /\*\*\s*(.+?)\s*\*\*/g;
// WhatsApp's rule: stars hug the words and are not stuck inside a word or number.
const BOLD = /(?<![\p{L}\p{N}*])\*(?![\s*])([^*\n]*?[^\s*])\*(?![\p{L}\p{N}*])/gu;

/** WhatsApp writes bold with a single asterisk; **text** is accepted too. */
function toSingleStars(text: string): string {
  return text.replace(DOUBLE_STARS, "*$1*");
}

/** Splits *bold* text: the odd-numbered parts are the bold ones. */
export function splitBold(text: string): string[] {
  return toSingleStars(text).split(BOLD);
}

export function stripBold(text: string): string {
  return toSingleStars(text).replace(BOLD, "$1");
}

export function buildMessage(
  template: string,
  vars: MessageVariables
): string {
  const replacements: Record<string, string> = {
    name: vars.name.trim(),
    member: vars.member.trim(),
    caption: toSingleStars(vars.caption.trim()),
    image_url: vars.image_url.trim(),
    stop_line: (vars.stop_line ?? "").trim(),
  };

  // Single-pass replacement prevents user caption text from expanding placeholders
  const rendered = template.replace(
    /\{(name|member|caption|image_url|stop_line)\}/g,
    (_, key: string) => replacements[key] ?? ""
  );

  // Clean up extra blank lines if optional placeholders (like stop_line) are blank
  return rendered
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function encodeWhatsAppText(text: string): string {
  return encodeURIComponent(text).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeWhatsAppText(message)}`;
}
