export const INITIAL_ADMIN_PASSWORD_HASH =
  '522c166549a964dc6bb702be407a4c47cf0de817677312db50e490cfb513e83d';

export function sanitizeHttpUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function clampString(value: string | undefined | null, maxLen: number): string {
  if (!value) return '';
  return value.trim().slice(0, maxLen);
}

export interface VideoEmbedInfo {
  kind: 'youtube' | 'vimeo' | 'direct';
  embedUrl: string;
}

export function parseVideoEmbed(rawUrl: string | undefined | null): VideoEmbedInfo | null {
  const safe = sanitizeHttpUrl(rawUrl);
  if (!safe) return null;

  try {
    const u = new URL(safe);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { kind: 'youtube', embedUrl: `https://www.youtube-nocookie.com/embed/${id}` };
      }
    }

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return { kind: 'youtube', embedUrl: `https://www.youtube-nocookie.com/embed/${v}` };
      }
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed') && parts[1] && /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1])) {
        return { kind: 'youtube', embedUrl: `https://www.youtube-nocookie.com/embed/${parts[1]}` };
      }
    }

    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const parts = u.pathname.split('/').filter(Boolean);
      const id = parts[parts.length - 1];
      if (id && /^\d{4,15}$/.test(id)) {
        return { kind: 'vimeo', embedUrl: `https://player.vimeo.com/video/${id}` };
      }
    }

    return { kind: 'direct', embedUrl: safe };
  } catch {
    return null;
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateRandomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => (b % 10).toString())
    .join('');
}
