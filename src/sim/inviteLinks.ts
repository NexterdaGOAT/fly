export type PendingInvite =
  | { kind: 'server'; code: string; mode: 'coop' | 'race' }
  | { kind: 'friend'; code: string };

const CODE_RE = /^[A-Z0-9]{4,16}$/;

export function buildServerInviteUrl(roomId: string, mode: 'coop' | 'race'): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set('join', roomId.toUpperCase());
  params.set('mode', mode);
  return `${base}?${params.toString()}`;
}

export function buildFriendInviteUrl(friendCode: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set('friend', friendCode.toUpperCase());
  return `${base}?${params.toString()}`;
}

export function parseStartupInviteParams(): PendingInvite | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const joinRaw = (params.get('join') || '').trim().toUpperCase();
    if (joinRaw && CODE_RE.test(joinRaw)) {
      const modeRaw = (params.get('mode') || 'coop').toLowerCase();
      return {
        kind: 'server',
        code: joinRaw,
        mode: modeRaw === 'race' ? 'race' : 'coop',
      };
    }
    const friendRaw = (params.get('friend') || '').trim().toUpperCase();
    if (friendRaw && CODE_RE.test(friendRaw)) {
      return {
        kind: 'friend',
        code: friendRaw,
      };
    }
  } catch {
    // Ignore malformed query strings
  }
  return null;
}

export function clearInviteParamsFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('join') && !url.searchParams.has('mode') && !url.searchParams.has('friend')) {
      return;
    }
    url.searchParams.delete('join');
    url.searchParams.delete('mode');
    url.searchParams.delete('friend');
    const qs = url.searchParams.toString();
    const nextUrl = `${url.pathname}${qs ? `?${qs}` : ''}${url.hash}`;
    window.history.replaceState({}, '', nextUrl);
  } catch {
    // Ignore history restrictions
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}
