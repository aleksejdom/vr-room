/**
 * Macht aus einer Nutzereingabe eine sichere http(s)-URL oder `null`.
 * Hotspot-Links landen auf öffentlichen Seiten — Schemata wie `javascript:`
 * dürfen dort nie als Linkziel ankommen.
 */
export function safeHttpUrl(input: string | null | undefined): string | null {
  const value = input?.trim();
  if (!value) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^[^/]+:\d+(\/|$)/.test(value);
  try {
    const url = new URL(hasScheme ? value : `https://${value}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return url.href;
  } catch {
    return null;
  }
}

/** Bild-URLs dürfen zusätzlich auf den eigenen Medien-Proxy zeigen. */
export function safeImageUrl(input: string | null | undefined): string | null {
  if (input?.startsWith("/api/media/")) return input;
  return safeHttpUrl(input);
}

export function getVideoEmbedUrl(input: string, autoplay = false): string | null {
  const href = safeHttpUrl(input);
  if (!href) return null;
  const url = new URL(href);
  const host = url.hostname.replace(/^(www|m)\./, "");
  const suffix = autoplay ? "?autoplay=1" : "";

  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    const id =
      host === "youtu.be"
        ? url.pathname.slice(1)
        : (url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]);
    return id && /^[\w-]{6,}$/.test(id)
      ? `https://www.youtube-nocookie.com/embed/${id}${suffix}`
      : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = url.pathname.match(/\/(\d+)/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}${suffix}` : null;
  }
  return null;
}
