/**
 * Turns a string into a lowercase, URL-friendly slug: accents are stripped,
 * whitespace and hyphens become single hyphens, any other character is dropped.
 * Strings with no usable character (e.g. non-Latin scripts) fall back to a slug of their UTF-8 base64 encoding.
 */
export default function slug(str: string): string {
  return slugify(str) || slugify(utf8Base64(str));
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[\s-]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
}

function utf8Base64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}
