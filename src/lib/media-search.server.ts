import { safeMediaUrl, youtubeId } from "./workspace";

const DIRECT_MEDIA_EXT_RE = /\.(?:mp3|wav|ogg|m4a|aac|flac|opus|mp4|webm|mov)(?:[?#].*)?$/i;

function isDirectMediaUrl(url: string): boolean {
  const safe = safeMediaUrl(url);
  if (!safe) return false;
  return Boolean(youtubeId(safe)) || DIRECT_MEDIA_EXT_RE.test(safe);
}

export async function searchYouTubeWatchUrl(query: string): Promise<string> {
  const cleaned = query.trim();
  if (!cleaned) return "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(cleaned)}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: controller.signal,
      },
    );
    clearTimeout(timer);
    if (!response.ok) return "";
    const html = await response.text();
    const rendererMatch = html.match(/"videoRenderer":\{"videoId":"([\w-]{11})"/);
    const fallbackMatch = rendererMatch ?? html.match(/"videoId":"([\w-]{11})"/);
    const id = fallbackMatch?.[1];
    return id ? `https://www.youtube.com/watch?v=${id}` : "";
  } catch {
    return "";
  }
}

export async function resolvePlayableMedia(query: string, suppliedUrl = ""): Promise<string> {
  if (suppliedUrl && isDirectMediaUrl(suppliedUrl)) {
    return safeMediaUrl(suppliedUrl);
  }
  const found = await searchYouTubeWatchUrl(query);
  if (found) return found;
  return suppliedUrl && isDirectMediaUrl(suppliedUrl) ? safeMediaUrl(suppliedUrl) : "";
}
