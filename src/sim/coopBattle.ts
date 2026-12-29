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
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { ContinentId } from './continents';
import type { PlayMode } from './combatTypes';
import { generateRoomCode, sanitizeContinent, sanitizeRoomCode } from './endlessOnline';

export type CoopRoomStatus = 'waiting' | 'active' | 'ended';
export type RoomVisibility = 'public' | 'friends';

export interface CoopBattleRoom {
  roomId: string;
  hostUid: string;
  hostName: string;
  continentId: ContinentId;
  status: CoopRoomStatus;
  capturedBases: Record<string, string>; // B1..B15 -> capturer uid
  reviveMap: Record<string, number>; // targetUid -> monotonic revive counter
  members: Record<string, string>; // memberUid -> displayName (persists for rejoin/resume)
  bossDefeated: boolean;
  isOpen: boolean;
  visibility: RoomVisibility;
}

export interface CoopBattlePlayer {
  uid: string;
  roomId: string;
  displayName: string;
  mode: PlayMode;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hpPct: number;
  kills: number;
  reviveKits: number;
  alive: boolean;
  paintHex?: number;
}

function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw || 'Pilot').replace(/[^\w\- ]+/g, '').trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : 'Pilot';
}

function clampNum(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function sanitizeCapturedBases(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^B\d{1,2}$/.test(k) && typeof v === 'string' && v.length > 0 && v.length <= 128) {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeReviveMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^[a-zA-Z0-9_-]{1,128}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[k] = Math.floor(v);
    }
  }
  return out;
}

function sanitizeMembers(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(out).length >= 16) break;
    if (/^[a-zA-Z0-9_-]{1,128}$/.test(k) && typeof v === 'string') {
      out[k] = sanitizeDisplayName(v);
    }
  }
  return out;
}

function sanitizeVisibility(raw: unknown, isOpen?: unknown): RoomVisibility {
  if (raw === 'friends') return 'friends';
  if (raw === 'public') return 'public';
  return isOpen === false ? 'friends' : 'public';
}

function mapCoopDoc(docId: string, d: Partial<CoopBattleRoom>): CoopBattleRoom {
  const visibility = sanitizeVisibility(d.visibility, d.isOpen);
  return {
    roomId: String(d.roomId || docId),
    hostUid: String(d.hostUid || ''),
    hostName: sanitizeDisplayName(d.hostName),
    continentId: sanitizeContinent(String(d.continentId || 'north_america')),
    status: (d.status as CoopRoomStatus) || 'waiting',
    capturedBases: sanitizeCapturedBases(d.capturedBases),
    reviveMap: sanitizeReviveMap(d.reviveMap),
    members: sanitizeMembers(d.members),
    bossDefeated: Boolean(d.bossDefeated),
    isOpen: Boolean(d.isOpen),
    visibility,
  };
}

export async function getMyHostedCoopServer(): Promise<CoopBattleRoom | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const lockSnap = await getDoc(doc(db, 'hostLocks', user.uid));
    if (lockSnap.exists()) {
      const lockRoomId = String((lockSnap.data() as { roomId?: string }).roomId || '');
      if (lockRoomId) {
        const roomSnap = await getDoc(doc(db, 'coopRooms', lockRoomId));
        if (roomSnap.exists()) {
          const room = mapCoopDoc(roomSnap.id, roomSnap.data() as Partial<CoopBattleRoom>);
          if (room.status !== 'ended') return room;
        }
      }
    }
    const q = query(collection(db, 'coopRooms'), where('hostUid', '==', user.uid), limit(5));
    const snap = await getDocs(q);
    for (const s of snap.docs) {
      const room = mapCoopDoc(s.id, s.data() as Partial<CoopBattleRoom>);
      if (room.status !== 'ended') return room;
    }
    return null;
  } catch (err) {
    console.warn('Could not check existing hosted co-op server:', err);
    return null;
  }
}

export async function createCoopBattleRoom(
  continentId: ContinentId,
  initialCapturedBaseCodes: string[] = [],
  bossDefeated = false,
  displayName?: string,
  visibility: RoomVisibility = 'public'
): Promise<CoopBattleRoom> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to host a Team Co-op Battle.');

  const existing = await getMyHostedCoopServer();
  if (existing) {
    throw new Error(
      `You can only host 1 server at a time. Resume or close ${existing.roomId} first.`
    );
  }

  const roomId = generateRoomCode();
  const path = `coopRooms/${roomId}`;
  const safeName = sanitizeDisplayName(displayName || user.displayName);
  const safeCont = sanitizeContinent(continentId);
  const safeVis: RoomVisibility = visibility === 'friends' ? 'friends' : 'public';
  const isOpen = safeVis === 'public';

  const capturedBases: Record<string, string> = {};
  for (const code of initialCapturedBaseCodes) {
    if (/^B\d{1,2}$/.test(code) && Object.keys(capturedBases).length < 15) {
      capturedBases[code] = user.uid;
    }
  }

  const members: Record<string, string> = { [user.uid]: safeName };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'coopRooms', roomId), {
      roomId,
      hostUid: user.uid,
      hostName: safeName,
      continentId: safeCont,
      status: 'waiting',
      capturedBases,
      reviveMap: {},
      members,
      bossDefeated: Boolean(bossDefeated),
      isOpen,
      visibility: safeVis,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'hostLocks', user.uid), {
      uid: user.uid,
      roomId,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'coopRooms', roomId, 'players', user.uid), {
      uid: user.uid,
      roomId,
      displayName: safeName,
      mode: 'air',
      x: 0,
      y: 120,
      z: 820,
      yaw: 0,
      hpPct: 100,
      kills: 0,
      reviveKits: 0,
      alive: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      roomId,
      hostUid: user.uid,
      hostName: safeName,
      continentId: safeCont,
      status: 'waiting',
      capturedBases,
      reviveMap: {},
      members,
      bossDefeated: Boolean(bossDefeated),
      isOpen,
      visibility: safeVis,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinCoopBattleRoom(
  rawCode: string,
  displayName?: string
): Promise<CoopBattleRoom | null> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to join a Team Co-op Battle.');
  const roomId = sanitizeRoomCode(rawCode);
  if (roomId.length < 4) return null;
  const path = `coopRooms/${roomId}`;

  try {
    const snap = await getDoc(doc(db, 'coopRooms', roomId));
    if (!snap.exists()) return null;
    const d = snap.data() as Partial<CoopBattleRoom>;
    if (d.status === 'ended') return null;

    const safeName = sanitizeDisplayName(displayName || user.displayName);
    let members = sanitizeMembers(d.members);
    if (
      members[user.uid] !== safeName &&
      (user.uid in members || Object.keys(members).length < 16)
    ) {
      try {
        const roomRef = doc(db, 'coopRooms', roomId);
        members = await runTransaction(db, async (tx) => {
          const txSnap = await tx.get(roomRef);
          if (!txSnap.exists()) return members;
          const cur = sanitizeMembers((txSnap.data() as Partial<CoopBattleRoom>).members);
          if (cur[user.uid] !== safeName && (user.uid in cur || Object.keys(cur).length < 16)) {
            cur[user.uid] = safeName;
            tx.update(roomRef, {
              members: cur,
              updatedAt: serverTimestamp(),
            });
          }
          return cur;
        });
      } catch (err) {
        console.warn('Could not register member in co-op server:', err);
      }
    }

    await setDoc(doc(db, 'coopRooms', roomId, 'players', user.uid), {
      uid: user.uid,
      roomId,
      displayName: safeName,
      mode: 'air',
      x: 0,
      y: 120,
      z: 820,
      yaw: 0,
      hpPct: 100,
      kills: 0,
      reviveKits: 0,
      alive: true,
      updatedAt: serverTimestamp(),
    });

    return mapCoopDoc(roomId, { ...d, members });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listOpenCoopBattleRooms(friendUids: string[] = []): Promise<CoopBattleRoom[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = 'coopRooms';
  try {
    const byId = new Map<string, CoopBattleRoom>();
    const addSnap = (docs: Array<{ id: string; data: () => unknown }>) => {
      for (const docSnap of docs) {
        const room = mapCoopDoc(docSnap.id, docSnap.data() as Partial<CoopBattleRoom>);
        if (room.status !== 'ended') byId.set(room.roomId, room);
      }
    };

    const pubSnap = await getDocs(
      query(collection(db, path), where('isOpen', '==', true), limit(25))
    );
    addSnap(pubSnap.docs);

    const ownSnap = await getDocs(
      query(collection(db, path), where('hostUid', '==', user.uid), limit(5))
    );
    addSnap(ownSnap.docs);

    const uniqueFriends = Array.from(new Set(friendUids.filter((id) => id && id !== user.uid))).slice(0, 20);
    for (const fUid of uniqueFriends) {
      try {
        const fSnap = await getDocs(
          query(collection(db, path), where('hostUid', '==', fUid), limit(2))
        );
        addSnap(fSnap.docs);
      } catch {
        // skip if friendship changed mid-query
      }
    }

    return Array.from(byId.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setCoopRoomVisibility(
  roomId: string,
  visibility: RoomVisibility
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  const safeVis: RoomVisibility = visibility === 'friends' ? 'friends' : 'public';
  const path = `coopRooms/${safeId}`;
  try {
    await updateDoc(doc(db, 'coopRooms', safeId), {
      visibility: safeVis,
      isOpen: safeVis === 'public',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function launchCoopBattleRoom(roomId: string, continentId?: ContinentId): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  const path = `coopRooms/${safeId}`;
  try {
    const patch: Record<string, unknown> = {
      status: 'active',
      updatedAt: serverTimestamp(),
    };
    if (continentId) patch.continentId = sanitizeContinent(continentId);
    await updateDoc(doc(db, 'coopRooms', safeId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markCoopBaseCaptured(roomId: string, baseCode: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !/^B\d{1,2}$/.test(baseCode)) return;
  const safeId = sanitizeRoomCode(roomId);
  const roomRef = doc(db, 'coopRooms', safeId);
  const path = `coopRooms/${safeId}`;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const d = snap.data() as Partial<CoopBattleRoom>;
      if (d.status !== 'active') return;
      const captured = sanitizeCapturedBases(d.capturedBases);
      if (captured[baseCode]) return;
      captured[baseCode] = user.uid;
      tx.update(roomRef, {
        capturedBases: captured,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markCoopBossDefeated(roomId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  const path = `coopRooms/${safeId}`;
  try {
    await updateDoc(doc(db, 'coopRooms', safeId), {
      bossDefeated: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function triggerCoopRevive(roomId: string, targetUid: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) return false;
  const safeId = sanitizeRoomCode(roomId);
  const roomRef = doc(db, 'coopRooms', safeId);
  const path = `coopRooms/${safeId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return false;
      const d = snap.data() as Partial<CoopBattleRoom>;
      if (d.status !== 'active') return false;
      const reviveMap = sanitizeReviveMap(d.reviveMap);
      reviveMap[targetUid] = (reviveMap[targetUid] || 0) + 1;
      tx.update(roomRef, {
        reviveMap,
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushCoopPlayerState(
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
    reviveKits: number;
    alive: boolean;
    paintHex?: number;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  const path = `coopRooms/${safeId}/players/${user.uid}`;
  try {
    const payload: Record<string, unknown> = {
      displayName: sanitizeDisplayName(state.displayName || user.displayName),
      mode: state.mode === 'car' || state.mode === 'foot' ? state.mode : 'air',
      x: Math.round(clampNum(state.x, -14500, 14500) * 10) / 10,
      y: Math.round(clampNum(state.y, -400, 14500) * 10) / 10,
      z: Math.round(clampNum(state.z, -14500, 14500) * 10) / 10,
      yaw: Math.round(clampNum(state.yaw, -90, 90) * 100) / 100,
      hpPct: Math.round(clampNum(state.hpPct, 0, 100)),
      kills: Math.round(clampNum(state.kills, 0, 100000)),
      reviveKits: Math.round(clampNum(state.reviveKits, 0, 10)),
      alive: Boolean(state.alive),
      updatedAt: serverTimestamp(),
    };
    if (typeof state.paintHex === 'number' && Number.isFinite(state.paintHex)) {
      payload.paintHex = Math.max(0, Math.min(0xffffff, Math.floor(state.paintHex)));
    }
    await updateDoc(doc(db, 'coopRooms', safeId, 'players', user.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveCoopBattleRoom(roomId: string, closeServer = false): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  try {
    if (closeServer) {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'coopRooms', safeId, 'players', user.uid));
      batch.update(doc(db, 'coopRooms', safeId), {
        status: 'ended',
        isOpen: false,
        updatedAt: serverTimestamp(),
      });
      const lockRef = doc(db, 'hostLocks', user.uid);
      const lockSnap = await getDoc(lockRef);
      if (lockSnap.exists() && (lockSnap.data() as { roomId?: string }).roomId === safeId) {
        batch.delete(lockRef);
      }
      await batch.commit();
    } else {
      await deleteDoc(doc(db, 'coopRooms', safeId, 'players', user.uid));
    }
  } catch (err) {
    console.warn('Leave co-op battle room cleanup warning:', err);
  }
}

export function subscribeToCoopBattleRoom(
  roomId: string,
  onRoom: (room: CoopBattleRoom | null) => void,
  onPlayers: (players: CoopBattlePlayer[]) => void
): Unsubscribe {
  const safeId = sanitizeRoomCode(roomId);
  const roomPath = `coopRooms/${safeId}`;
  const playersPath = `coopRooms/${safeId}/players`;

  const unsubRoom = onSnapshot(
    doc(db, 'coopRooms', safeId),
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      const d = snap.data() as Partial<CoopBattleRoom>;
      onRoom(mapCoopDoc(safeId, d));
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
      const list: CoopBattlePlayer[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Partial<CoopBattlePlayer>;
        return {
          uid: String(d.uid || docSnap.id),
          roomId: safeId,
          displayName: sanitizeDisplayName(d.displayName),
          mode: d.mode === 'car' || d.mode === 'foot' ? d.mode : 'air',
          x: Number(d.x || 0),
          y: Number(d.y || 0),
          z: Number(d.z || 0),
          yaw: Number(d.yaw || 0),
          hpPct: clampNum(Number(d.hpPct ?? 100), 0, 100),
          kills: Math.max(0, Math.round(Number(d.kills || 0))),
          reviveKits: Math.max(0, Math.min(10, Math.round(Number(d.reviveKits || 0)))),
          alive: d.alive !== false,
          paintHex: typeof d.paintHex === 'number' && Number.isFinite(d.paintHex) ? Math.max(0, Math.min(0xffffff, Math.floor(d.paintHex))) : undefined,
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
