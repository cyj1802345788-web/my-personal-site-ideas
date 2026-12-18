export function normalizeText(input) {
  return String(input ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/^[*＊※·\s]+/g, "")
    .replace(/\s*:+\s*$/g, "")
    .trim();
}

export function normalizeDomain(url) {
  if (!url) return "";
  try {
    const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(String(url)) ? String(url) : `https://${url}`;
    return new URL(candidate).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}
