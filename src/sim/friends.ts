import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export type FriendStatus = 'pending' | 'accepted';

export interface FriendEntry {
  pairId: string;
  otherUid: string;
  otherName: string;
  requesterUid: string;
  status: FriendStatus;
}

export interface FriendsState {
  accepted: FriendEntry[];
  incoming: FriendEntry[];
  outgoing: FriendEntry[];
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FRIEND_CODE_KEY_PREFIX = 'skyline_friend_code_';

function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw || 'Pilot').replace(/[^\w\- ]+/g, '').trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : 'Pilot';
}

export function sanitizeFriendCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function buildFriendPairId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}

function deriveDeterministicCode(uid: string, salt = 0): string {
  let h1 = 2166136261 ^ salt;
  let h2 = 5381 + salt * 31;
  for (let i = 0; i < uid.length; i++) {
    const ch = uid.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 = Math.imul(h2, 33) ^ ch;
  }
  let out = '';
  let state = (h1 >>> 0) ^ ((h2 >>> 0) << 1);
  for (let i = 0; i < 6; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out += CODE_CHARS[state % CODE_CHARS.length];
  }
  return out;
}

export async function ensureMyFriendCode(displayName?: string): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const safeName = sanitizeDisplayName(displayName || user.displayName);
  const cacheKey = `${FRIEND_CODE_KEY_PREFIX}${user.uid}`;
  let cached: string | null = null;
  try {
    cached = window.localStorage.getItem(cacheKey);
  } catch {
    cached = null;
  }

  for (let salt = 0; salt < 12; salt++) {
    const candidate =
      salt === 0 && cached && /^[A-Z0-9]{4,12}$/.test(cached)
        ? cached
        : deriveDeterministicCode(user.uid, salt);
    const ref = doc(db, 'friendCodes', candidate);
    const path = `friendCodes/${candidate}`;
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          code: candidate,
          uid: user.uid,
          displayName: safeName,
          updatedAt: serverTimestamp(),
        });
        try {
          window.localStorage.setItem(cacheKey, candidate);
        } catch {
          // ignore storage errors
        }
        return candidate;
      }
      const d = snap.data() as { uid?: string; displayName?: string };
      if (d.uid === user.uid) {
        if (d.displayName !== safeName) {
          await updateDoc(ref, {
            displayName: safeName,
            updatedAt: serverTimestamp(),
          });
        }
        try {
          window.localStorage.setItem(cacheKey, candidate);
        } catch {
          // ignore storage errors
        }
        return candidate;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
  return null;
}

export async function sendFriendRequestByCode(
  rawCode: string,
  displayName?: string
): Promise<{ ok: boolean; message: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, message: 'Sign in with Google first.' };
  const code = sanitizeFriendCode(rawCode);
  if (code.length < 4) return { ok: false, message: 'Enter a valid 6-character friend code.' };

  try {
    const codeSnap = await getDoc(doc(db, 'friendCodes', code));
    if (!codeSnap.exists()) {
      return { ok: false, message: `No player found with friend code "${code}".` };
    }
    const target = codeSnap.data() as { uid?: string; displayName?: string };
    const targetUid = String(target.uid || '');
    if (!targetUid || targetUid === user.uid) {
      return { ok: false, message: 'You cannot add your own friend code.' };
    }
    const targetName = sanitizeDisplayName(target.displayName);
    const myName = sanitizeDisplayName(displayName || user.displayName);
    const pairId = buildFriendPairId(user.uid, targetUid);
    const pairRef = doc(db, 'friends', pairId);

    const existingSnap = await getDoc(pairRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as { status?: string; requesterUid?: string };
      if (existingData.status === 'accepted') {
        return { ok: false, message: `You are already friends with ${targetName}.` };
      }
      if (existingData.requesterUid !== user.uid) {
        await updateDoc(pairRef, {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        return { ok: true, message: `Accepted ${targetName}'s friend request!` };
      }
      return { ok: false, message: `Friend request to ${targetName} is already pending.` };
    }

    const user1IsMe = user.uid < targetUid;
    await setDoc(pairRef, {
      pairId,
      user1Uid: user1IsMe ? user.uid : targetUid,
      user1Name: user1IsMe ? myName : targetName,
      user2Uid: user1IsMe ? targetUid : user.uid,
      user2Name: user1IsMe ? targetName : myName,
      requesterUid: user.uid,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true, message: `Friend request sent to ${targetName}!` };
  } catch (error) {
    console.warn('Send friend request error:', error);
    return { ok: false, message: 'Could not send friend request right now.' };
  }
}

export async function acceptFriendRequest(pairId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = `friends/${pairId}`;
  try {
    await updateDoc(doc(db, 'friends', pairId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriendOrRequest(pairId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = `friends/${pairId}`;
  try {
    await deleteDoc(doc(db, 'friends', pairId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToFriends(onUpdate: (state: FriendsState) => void): Unsubscribe {
  const user = auth.currentUser;
  if (!user) {
    onUpdate({ accepted: [], incoming: [], outgoing: [] });
    return () => {};
  }

  let docsAsUser1: Array<Record<string, unknown>> = [];
  let docsAsUser2: Array<Record<string, unknown>> = [];

  const emit = () => {
    const byId = new Map<string, FriendEntry>();
    for (const d of [...docsAsUser1, ...docsAsUser2]) {
      const pairId = String(d.pairId || '');
      if (!pairId) continue;
      const user1Uid = String(d.user1Uid || '');
      const user2Uid = String(d.user2Uid || '');
      const isUser1 = user1Uid === user.uid;
      const otherUid = isUser1 ? user2Uid : user1Uid;
      const otherName = sanitizeDisplayName(
        String(isUser1 ? d.user2Name || 'Pilot' : d.user1Name || 'Pilot')
      );
      const status: FriendStatus = d.status === 'accepted' ? 'accepted' : 'pending';
      byId.set(pairId, {
        pairId,
        otherUid,
        otherName,
        requesterUid: String(d.requesterUid || ''),
        status,
      });
    }
    const accepted: FriendEntry[] = [];
    const incoming: FriendEntry[] = [];
    const outgoing: FriendEntry[] = [];
    for (const entry of byId.values()) {
      if (entry.status === 'accepted') accepted.push(entry);
      else if (entry.requesterUid === user.uid) outgoing.push(entry);
      else incoming.push(entry);
    }
    accepted.sort((a, b) => a.otherName.localeCompare(b.otherName));
    incoming.sort((a, b) => a.otherName.localeCompare(b.otherName));
    outgoing.sort((a, b) => a.otherName.localeCompare(b.otherName));
    onUpdate({ accepted, incoming, outgoing });
  };

  const q1 = query(collection(db, 'friends'), where('user1Uid', '==', user.uid), limit(50));
  const q2 = query(collection(db, 'friends'), where('user2Uid', '==', user.uid), limit(50));

  const unsub1 = onSnapshot(
    q1,
    (snap) => {
      docsAsUser1 = snap.docs.map((s) => ({ pairId: s.id, ...s.data() }));
      emit();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'friends');
    }
  );
  const unsub2 = onSnapshot(
    q2,
    (snap) => {
      docsAsUser2 = snap.docs.map((s) => ({ pairId: s.id, ...s.data() }));
      emit();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'friends');
    }
  );

  return () => {
    unsub1();
    unsub2();
  };
}
