import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { CONTINENTS, type ContinentId } from './continents';
import type { PlayMode } from './combatTypes';
import { generateRoomCode, sanitizeContinent, sanitizeRoomCode } from './endlessOnline';

export type BattleRoomStatus = 'voting' | 'active' | 'ended';

export interface OnlineBattleRoom {
  roomId: string;
  hostUid: string;
  hostName: string;
  continentId: ContinentId;
  status: BattleRoomStatus;
  baseOwners: Record<string, string>; // base code (B1..B15) -> owner uid
  winnerUid: string;
  winnerName: string;
  isOpen: boolean;
}

export interface OnlineBattlePlayer {
  uid: string;
  roomId: string;
  displayName: string;
  voteContinent: ContinentId;
  mode: PlayMode;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hpPct: number;
  kills: number;
  basesCaptured: number;
  alive: boolean;
}

function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw || 'Pilot').replace(/[^\w\- ]+/g, '').trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : 'Pilot';
}

function clampNum(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function sanitizeBaseOwners(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^B\d{1,2}$/.test(k) && typeof v === 'string' && v.length > 0 && v.length <= 128) {
      out[k] = v;
    }
  }
  return out;
}

export function tallyContinentVotes(
  players: OnlineBattlePlayer[],
  fallback: ContinentId = 'north_america'
): { winner: ContinentId; counts: Record<ContinentId, number> } {
  const counts: Record<ContinentId, number> = {
    north_america: 0,
    south_america: 0,
    europe: 0,
    africa: 0,
    asia: 0,
    oceania: 0,
    antarctica: 0,
  };
  for (const p of players) {
    counts[sanitizeContinent(p.voteContinent)]++;
  }
  let best = fallback;
  let bestVotes = -1;
  for (const c of CONTINENTS) {
    if (counts[c.id] > bestVotes) {
      bestVotes = counts[c.id];
      best = c.id;
    }
  }
  return { winner: best, counts };
}

export async function createBattleRoom(displayName?: string): Promise<OnlineBattleRoom> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to host an Online Battle.');
  const roomId = generateRoomCode();
  const path = `battleRooms/${roomId}`;
  const safeName = sanitizeDisplayName(displayName || user.displayName);

  try {
    await setDoc(doc(db, 'battleRooms', roomId), {
      roomId,
      hostUid: user.uid,
      hostName: safeName,
      continentId: 'north_america',
      status: 'voting',
      baseOwners: {},
      winnerUid: '',
      winnerName: '',
      isOpen: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'battleRooms', roomId, 'players', user.uid), {
      uid: user.uid,
      roomId,
      displayName: safeName,
      voteContinent: 'north_america',
      mode: 'air',
      x: 0,
      y: 120,
      z: 820,
      yaw: 0,
      hpPct: 100,
      kills: 0,
      basesCaptured: 0,
      alive: true,
      updatedAt: serverTimestamp(),
    });
    return {
      roomId,
      hostUid: user.uid,
      hostName: safeName,
      continentId: 'north_america',
      status: 'voting',
      baseOwners: {},
      winnerUid: '',
      winnerName: '',
      isOpen: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinBattleRoom(
  rawCode: string,
  displayName?: string
): Promise<OnlineBattleRoom | null> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to join an Online Battle.');
  const roomId = sanitizeRoomCode(rawCode);
  if (roomId.length < 4) return null;
  const path = `battleRooms/${roomId}`;

  try {
    const snap = await getDoc(doc(db, 'battleRooms', roomId));
    if (!snap.exists()) return null;
    const d = snap.data() as Partial<OnlineBattleRoom>;
    if (d.status === 'ended') return null;

    const safeName = sanitizeDisplayName(displayName || user.displayName);
    await setDoc(doc(db, 'battleRooms', roomId, 'players', user.uid), {
      uid: user.uid,
      roomId,
      displayName: safeName,
      voteContinent: sanitizeContinent(String(d.continentId || 'north_america')),
      mode: 'air',
      x: 0,
      y: 120,
      z: 820,
      yaw: 0,
      hpPct: 100,
      kills: 0,
      basesCaptured: 0,
      alive: true,
      updatedAt: serverTimestamp(),
    });

    return {
      roomId,
      hostUid: String(d.hostUid || ''),
      hostName: sanitizeDisplayName(d.hostName),
      continentId: sanitizeContinent(String(d.continentId || 'north_america')),
      status: (d.status as BattleRoomStatus) || 'voting',
      baseOwners: sanitizeBaseOwners(d.baseOwners),
      winnerUid: String(d.winnerUid || ''),
      winnerName: String(d.winnerName || ''),
      isOpen: Boolean(d.isOpen),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listOpenBattleRooms(): Promise<OnlineBattleRoom[]> {
  if (!auth.currentUser) return [];
  const path = 'battleRooms';
  try {
    const q = query(collection(db, path), where('isOpen', '==', true), limit(15));
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data() as Partial<OnlineBattleRoom>;
        return {
          roomId: String(d.roomId || docSnap.id),
          hostUid: String(d.hostUid || ''),
          hostName: sanitizeDisplayName(d.hostName),
          continentId: sanitizeContinent(String(d.continentId || 'north_america')),
          status: (d.status as BattleRoomStatus) || 'voting',
          baseOwners: sanitizeBaseOwners(d.baseOwners),
          winnerUid: String(d.winnerUid || ''),
          winnerName: String(d.winnerName || ''),
          isOpen: Boolean(d.isOpen),
        };
      })
      .filter((r) => r.status !== 'ended');
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function castBattleContinentVote(
  roomId: string,
  continentId: ContinentId
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  const path = `battleRooms/${safeId}/players/${user.uid}`;
  try {
    await updateDoc(doc(db, 'battleRooms', safeId, 'players', user.uid), {
      voteContinent: sanitizeContinent(continentId),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function launchBattleRoom(roomId: string, continentId: ContinentId): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  const path = `battleRooms/${safeId}`;
  try {
    await updateDoc(doc(db, 'battleRooms', safeId), {
      continentId: sanitizeContinent(continentId),
      status: 'active',
      baseOwners: {},
      winnerUid: '',
      winnerName: '',
      isOpen: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimBattleBase(
  roomId: string,
  baseCode: string
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !/^B\d{1,2}$/.test(baseCode)) return false;
  const safeId = sanitizeRoomCode(roomId);
  const roomRef = doc(db, 'battleRooms', safeId);
  const path = `battleRooms/${safeId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return false;
      const d = snap.data() as Partial<OnlineBattleRoom>;
      if (d.status !== 'active') return false;
      const owners = sanitizeBaseOwners(d.baseOwners);
      if (owners[baseCode]) return owners[baseCode] === user.uid;
      owners[baseCode] = user.uid;
      tx.update(roomRef, {
        baseOwners: owners,
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function endBattleRoom(
  roomId: string,
  winnerUid: string,
  winnerName: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  const path = `battleRooms/${safeId}`;
  try {
    await updateDoc(doc(db, 'battleRooms', safeId), {
      status: 'ended',
      isOpen: false,
      winnerUid: winnerUid.slice(0, 128),
      winnerName: sanitizeDisplayName(winnerName),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushBattlePlayerState(
  roomId: string,
  state: {
    displayName?: string;
    mode: PlayMode;
    x: number;
    y: number;
    z: number;
    yaw: number;
    hpPct: number;
    kills: number;
    basesCaptured: number;
    alive: boolean;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  const path = `battleRooms/${safeId}/players/${user.uid}`;
  try {
    await updateDoc(doc(db, 'battleRooms', safeId, 'players', user.uid), {
      displayName: sanitizeDisplayName(state.displayName || user.displayName),
      mode: state.mode === 'car' || state.mode === 'foot' ? state.mode : 'air',
      x: Math.round(clampNum(state.x, -14500, 14500) * 10) / 10,
      y: Math.round(clampNum(state.y, -400, 14500) * 10) / 10,
      z: Math.round(clampNum(state.z, -14500, 14500) * 10) / 10,
      yaw: Math.round(clampNum(state.yaw, -90, 90) * 100) / 100,
      hpPct: Math.round(clampNum(state.hpPct, 0, 100)),
      kills: Math.round(clampNum(state.kills, 0, 100000)),
      basesCaptured: Math.round(clampNum(state.basesCaptured, 0, 16)),
      alive: Boolean(state.alive),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveBattleRoom(roomId: string, isHost: boolean): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  try {
    await deleteDoc(doc(db, 'battleRooms', safeId, 'players', user.uid));
    if (isHost) {
      await updateDoc(doc(db, 'battleRooms', safeId), {
        status: 'ended',
        isOpen: false,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Leave battle room cleanup warning:', err);
  }
}

export function subscribeToBattleRoom(
  roomId: string,
  onRoom: (room: OnlineBattleRoom | null) => void,
  onPlayers: (players: OnlineBattlePlayer[]) => void
): Unsubscribe {
  const safeId = sanitizeRoomCode(roomId);
  const roomPath = `battleRooms/${safeId}`;
  const playersPath = `battleRooms/${safeId}/players`;

  const unsubRoom = onSnapshot(
    doc(db, 'battleRooms', safeId),
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      const d = snap.data() as Partial<OnlineBattleRoom>;
      onRoom({
        roomId: String(d.roomId || safeId),
        hostUid: String(d.hostUid || ''),
        hostName: sanitizeDisplayName(d.hostName),
        continentId: sanitizeContinent(String(d.continentId || 'north_america')),
        status: (d.status as BattleRoomStatus) || 'voting',
        baseOwners: sanitizeBaseOwners(d.baseOwners),
        winnerUid: String(d.winnerUid || ''),
        winnerName: String(d.winnerName || ''),
        isOpen: Boolean(d.isOpen),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, roomPath);
    }
  );

  const playersQuery = query(
    collection(db, playersPath),
    where('roomId', '==', safeId),
    limit(12)
  );
  const unsubPlayers = onSnapshot(
    playersQuery,
    (snap) => {
      const list: OnlineBattlePlayer[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Partial<OnlineBattlePlayer>;
        return {
          uid: String(d.uid || docSnap.id),
          roomId: safeId,
          displayName: sanitizeDisplayName(d.displayName),
          voteContinent: sanitizeContinent(String(d.voteContinent || 'north_america')),
          mode: d.mode === 'car' || d.mode === 'foot' ? d.mode : 'air',
          x: Number(d.x || 0),
          y: Number(d.y || 0),
          z: Number(d.z || 0),
          yaw: Number(d.yaw || 0),
          hpPct: clampNum(Number(d.hpPct ?? 100), 0, 100),
          kills: Math.max(0, Math.round(Number(d.kills || 0))),
          basesCaptured: Math.max(0, Math.min(16, Math.round(Number(d.basesCaptured || 0)))),
          alive: d.alive !== false,
        };
      });
      onPlayers(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, playersPath);
    }
  );

  return () => {
    unsubRoom();
    unsubPlayers();
  };
}
