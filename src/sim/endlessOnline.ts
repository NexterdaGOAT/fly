import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import type { ContinentId } from './continents';
import type { PlayMode } from './combatTypes';

export type SurvivalRoomStatus = 'waiting' | 'active' | 'wave30' | 'ended';

export interface OnlineSurvivalRoom {
  roomId: string;
  hostUid: string;
  hostName: string;
  continentId: ContinentId;
  difficultyTier: number;
  wave: number;
  waveKills: number;
  status: SurvivalRoomStatus;
  isOpen: boolean;
}

export interface OnlineSquadmate {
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
  alive: boolean;
  paintHex?: number;
}

export interface SurvivalLeaderboardEntry {
  id: string;
  uid: string;
  displayName: string;
  continentId: ContinentId;
  highestWave: number;
  kills: number;
  difficultyTier: number;
  isCoop: boolean;
}

const VALID_CONTINENTS: readonly ContinentId[] = [
  'north_america',
  'south_america',
  'europe',
  'africa',
  'asia',
  'oceania',
  'antarctica',
];

function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw || 'Pilot').replace(/[^\w\- ]+/g, '').trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : 'Pilot';
}

function clampNum(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function signInWithGoogleForOnline(): Promise<boolean> {
  try {
    await signInWithPopup(auth, googleProvider);
    return true;
  } catch (err) {
    console.warn('Google sign-in cancelled or failed:', err);
    return false;
  }
}

export async function signOutOnline(): Promise<void> {
  try {
    await signOut(auth);
  } catch (err) {
    console.warn('Sign-out error:', err);
  }
}

export function sanitizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

export function sanitizeContinent(id: string): ContinentId {
  return VALID_CONTINENTS.includes(id as ContinentId) ? (id as ContinentId) : 'north_america';
}

export async function createSurvivalRoom(
  continentId: ContinentId,
  difficultyTier: number,
  displayName?: string
): Promise<OnlineSurvivalRoom> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to host an online room.');
  const roomId = generateRoomCode();
  const path = `survivalRooms/${roomId}`;
  const safeName = sanitizeDisplayName(displayName || user.displayName);
  const safeContinent = sanitizeContinent(continentId);
  const safeTier = Math.round(clampNum(difficultyTier, 1, 50));

  try {
    await setDoc(doc(db, 'survivalRooms', roomId), {
      roomId,
      hostUid: user.uid,
      hostName: safeName,
      continentId: safeContinent,
      difficultyTier: safeTier,
      wave: 1,
      waveKills: 0,
      status: 'waiting',
      isOpen: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'survivalRooms', roomId, 'players', user.uid), {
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
      alive: true,
      updatedAt: serverTimestamp(),
    });
    return {
      roomId,
      hostUid: user.uid,
      hostName: safeName,
      continentId: safeContinent,
      difficultyTier: safeTier,
      wave: 1,
      waveKills: 0,
      status: 'waiting',
      isOpen: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinSurvivalRoom(
  rawCode: string,
  displayName?: string
): Promise<OnlineSurvivalRoom | null> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to join an online room.');
  const roomId = sanitizeRoomCode(rawCode);
  if (roomId.length < 4) return null;
  const path = `survivalRooms/${roomId}`;
  try {
    const snap = await getDoc(doc(db, 'survivalRooms', roomId));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<OnlineSurvivalRoom>;
    if (data.status === 'ended') return null;

    const safeName = sanitizeDisplayName(displayName || user.displayName);
    await setDoc(doc(db, 'survivalRooms', roomId, 'players', user.uid), {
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
      alive: true,
      updatedAt: serverTimestamp(),
    });

    return {
      roomId,
      hostUid: String(data.hostUid || ''),
      hostName: sanitizeDisplayName(data.hostName),
      continentId: sanitizeContinent(String(data.continentId || 'north_america')),
      difficultyTier: Math.round(clampNum(Number(data.difficultyTier || 1), 1, 50)),
      wave: Math.round(clampNum(Number(data.wave || 1), 1, 10000)),
      waveKills: Math.round(clampNum(Number(data.waveKills || 0), 0, 100000)),
      status: (data.status as SurvivalRoomStatus) || 'waiting',
      isOpen: Boolean(data.isOpen),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listOpenSurvivalRooms(): Promise<OnlineSurvivalRoom[]> {
  if (!auth.currentUser) return [];
  const path = 'survivalRooms';
  try {
    const q = query(
      collection(db, path),
      where('isOpen', '==', true),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Partial<OnlineSurvivalRoom>;
        return {
          roomId: String(data.roomId || d.id),
          hostUid: String(data.hostUid || ''),
          hostName: sanitizeDisplayName(data.hostName),
          continentId: sanitizeContinent(String(data.continentId || 'north_america')),
          difficultyTier: Math.round(clampNum(Number(data.difficultyTier || 1), 1, 50)),
          wave: Math.round(clampNum(Number(data.wave || 1), 1, 10000)),
          waveKills: Math.round(clampNum(Number(data.waveKills || 0), 0, 100000)),
          status: (data.status as SurvivalRoomStatus) || 'waiting',
          isOpen: Boolean(data.isOpen),
        };
      })
      .filter((r) => r.status !== 'ended');
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateRoomHostState(
  roomId: string,
  patch: Partial<Pick<OnlineSurvivalRoom, 'wave' | 'waveKills' | 'continentId' | 'difficultyTier' | 'status' | 'isOpen'>>
): Promise<void> {
  if (!auth.currentUser) return;
  const safeId = sanitizeRoomCode(roomId);
  const path = `survivalRooms/${safeId}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.wave !== undefined) clean.wave = Math.round(clampNum(patch.wave, 1, 10000));
  if (patch.waveKills !== undefined) clean.waveKills = Math.round(clampNum(patch.waveKills, 0, 100000));
  if (patch.continentId !== undefined) clean.continentId = sanitizeContinent(patch.continentId);
  if (patch.difficultyTier !== undefined) clean.difficultyTier = Math.round(clampNum(patch.difficultyTier, 1, 50));
  if (patch.status !== undefined) clean.status = patch.status;
  if (patch.isOpen !== undefined) clean.isOpen = Boolean(patch.isOpen);
  try {
    await updateDoc(doc(db, 'survivalRooms', safeId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushSquadmateState(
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
    alive: boolean;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  const path = `survivalRooms/${safeId}/players/${user.uid}`;
  try {
    await updateDoc(doc(db, 'survivalRooms', safeId, 'players', user.uid), {
      displayName: sanitizeDisplayName(state.displayName || user.displayName),
      mode: state.mode === 'car' || state.mode === 'foot' ? state.mode : 'air',
      x: Math.round(clampNum(state.x, -14500, 14500) * 10) / 10,
      y: Math.round(clampNum(state.y, -400, 14500) * 10) / 10,
      z: Math.round(clampNum(state.z, -14500, 14500) * 10) / 10,
      yaw: Math.round(clampNum(state.yaw, -90, 90) * 100) / 100,
      hpPct: Math.round(clampNum(state.hpPct, 0, 100)),
      kills: Math.round(clampNum(state.kills, 0, 100000)),
      alive: Boolean(state.alive),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveSurvivalRoom(roomId: string, isHost: boolean): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const safeId = sanitizeRoomCode(roomId);
  try {
    await deleteDoc(doc(db, 'survivalRooms', safeId, 'players', user.uid));
    if (isHost) {
      await updateDoc(doc(db, 'survivalRooms', safeId), {
        status: 'ended',
        isOpen: false,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Leave survival room cleanup warning:', err);
  }
}

export function subscribeToSurvivalRoom(
  roomId: string,
  onRoom: (room: OnlineSurvivalRoom | null) => void,
  onPlayers: (players: OnlineSquadmate[]) => void
): Unsubscribe {
  const safeId = sanitizeRoomCode(roomId);
  const roomPath = `survivalRooms/${safeId}`;
  const playersPath = `survivalRooms/${safeId}/players`;

  const unsubRoom = onSnapshot(
    doc(db, 'survivalRooms', safeId),
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      const d = snap.data() as Partial<OnlineSurvivalRoom>;
      onRoom({
        roomId: String(d.roomId || safeId),
        hostUid: String(d.hostUid || ''),
        hostName: sanitizeDisplayName(d.hostName),
        continentId: sanitizeContinent(String(d.continentId || 'north_america')),
        difficultyTier: Math.round(clampNum(Number(d.difficultyTier || 1), 1, 50)),
        wave: Math.round(clampNum(Number(d.wave || 1), 1, 10000)),
        waveKills: Math.round(clampNum(Number(d.waveKills || 0), 0, 100000)),
        status: (d.status as SurvivalRoomStatus) || 'waiting',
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
    limit(8)
  );
  const unsubPlayers = onSnapshot(
    playersQuery,
    (snap) => {
      const list: OnlineSquadmate[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Partial<OnlineSquadmate>;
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

export async function submitSurvivalScore(
  continentId: ContinentId,
  highestWave: number,
  kills: number,
  difficultyTier: number,
  isCoop: boolean,
  displayName?: string
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const safeCont = sanitizeContinent(continentId);
  const scoreId = `${user.uid}_${safeCont}`;
  const path = `survivalScores/${scoreId}`;
  const safeWave = Math.round(clampNum(highestWave, 1, 10000));
  const safeKills = Math.round(clampNum(kills, 0, 1000000));
  const safeTier = Math.round(clampNum(difficultyTier, 1, 50));
  const safeName = sanitizeDisplayName(displayName || user.displayName);

  try {
    const existingSnap = await getDoc(doc(db, 'survivalScores', scoreId));
    if (!existingSnap.exists()) {
      await setDoc(doc(db, 'survivalScores', scoreId), {
        uid: user.uid,
        displayName: safeName,
        continentId: safeCont,
        highestWave: safeWave,
        kills: safeKills,
        difficultyTier: safeTier,
        isCoop: Boolean(isCoop),
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    const prev = existingSnap.data() as Partial<SurvivalLeaderboardEntry>;
    const prevWave = Number(prev.highestWave || 0);
    const prevKills = Number(prev.kills || 0);
    if (safeWave > prevWave || (safeWave === prevWave && safeKills > prevKills)) {
      await updateDoc(doc(db, 'survivalScores', scoreId), {
        displayName: safeName,
        highestWave: Math.max(prevWave, safeWave),
        kills: Math.max(prevKills, safeKills),
        difficultyTier: safeTier,
        isCoop: Boolean(isCoop),
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchSurvivalLeaderboard(limitCount = 25): Promise<SurvivalLeaderboardEntry[]> {
  const path = 'survivalScores';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      orderBy('highestWave', 'desc'),
      limit(Math.max(1, Math.min(50, limitCount)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Partial<SurvivalLeaderboardEntry>;
      return {
        id: d.id,
        uid: String(data.uid || ''),
        displayName: sanitizeDisplayName(data.displayName),
        continentId: sanitizeContinent(String(data.continentId || 'north_america')),
        highestWave: Math.max(1, Math.round(Number(data.highestWave || 1))),
        kills: Math.max(0, Math.round(Number(data.kills || 0))),
        difficultyTier: Math.max(1, Math.round(Number(data.difficultyTier || 1))),
        isCoop: Boolean(data.isCoop),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
