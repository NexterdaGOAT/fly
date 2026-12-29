export interface MatchFeedItem {
  id: string;
  text: string;
  tone: 'ally' | 'rival' | 'revive' | 'boss';
  createdAtMs: number;
}

const LAST_COOP_KEY = 'skyline_last_coop_server_v1';

export interface SavedLastCoopServer {
  roomId: string;
  continentId: string;
  hostName: string;
  savedAtMs: number;
}

export function saveLastCoopServer(info: Omit<SavedLastCoopServer, 'savedAtMs'>): void {
  try {
    localStorage.setItem(
      LAST_COOP_KEY,
      JSON.stringify({ ...info, savedAtMs: Date.now() })
    );
  } catch {
    // ignore storage limits
  }
}

export function loadLastCoopServer(): SavedLastCoopServer | null {
  try {
    const raw = localStorage.getItem(LAST_COOP_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<SavedLastCoopServer>;
    if (typeof d.roomId !== 'string' || !/^[A-Z0-9]{4,16}$/.test(d.roomId)) return null;
    return {
      roomId: d.roomId,
      continentId: typeof d.continentId === 'string' ? d.continentId : 'north_america',
      hostName: typeof d.hostName === 'string' ? d.hostName : 'Team Server',
      savedAtMs: typeof d.savedAtMs === 'number' ? d.savedAtMs : 0,
    };
  } catch {
    return null;
  }
}

export function clearLastCoopServer(): void {
  try {
    localStorage.removeItem(LAST_COOP_KEY);
  } catch {
    // ignore
  }
}
