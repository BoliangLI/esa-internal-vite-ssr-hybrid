export interface NoteEntry {
  id: string;
  author: string;
  message: string;
  createdAt: string;
}

export const NOTES_COOKIE_NAME = 'esa_vite_ssr_notes';

export function parseNotesFromCookieHeader(cookieHeader: string | null | undefined): NoteEntry[] {
  if (!cookieHeader) return [];
  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key !== NOTES_COOKIE_NAME) continue;
    const raw = part.slice(idx + 1).trim();
    try {
      const decoded = decodeURIComponent(raw);
      const parsed = JSON.parse(decoded);
      if (Array.isArray(parsed)) {
        return (parsed as NoteEntry[]).slice(0, 8);
      }
    } catch {
      return [];
    }
  }
  return [];
}

export function noteHeaders(notes: NoteEntry[], secure: boolean): Headers {
  const value = encodeURIComponent(JSON.stringify(notes.slice(0, 8)));
  const maxAge = notes.length ? 86400 : 0;
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  for (const path of ['/actions', '/api/notes']) {
    headers.append('Set-Cookie',
      `${NOTES_COOKIE_NAME}=${value}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`
    );
  }
  return headers;
}
