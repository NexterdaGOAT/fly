import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

const CLOUD_SAVE_VERSION = 1;
const MAX_JSON_BYTES = 59000;
const MAX_ENDLESS_BYTES = 7800;

export interface EndlessSaveSnapshot {
  tier: string;
  unlockedIdx: number;
  bestWave: number;
}

export interface CloudSaveSummary {
  totalBasesCaptured: number;
  credits: number;
  xp: number;
}

export interface CloudSaveRecord extends CloudSaveSummary {
  uid: string;
  version: number;
  careerJson: string;
  campaignJson: string;
  endlessJson: string;
  updatedAtMs: number;
}

export interface CloudSavePayload extends CloudSaveSummary {
  careerJson: string;
  campaignJson: string;
  endlessJson: string;
}

function clampNonNegInt(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, Math.floor(value)));
}

export function hashSavePayload(payload: CloudSavePayload): string {
  const input = `${payload.totalBasesCaptured}|${payload.credits}|${payload.xp}|${payload.careerJson}|${payload.campaignJson}|${payload.endlessJson}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16)}_${(h1 >>> 0).toString(16)}_${input.length}`;
}

export function shouldPreferCloudSave(local: CloudSaveSummary, cloud: CloudSaveSummary): boolean {
  if (cloud.totalBasesCaptured !== local.totalBasesCaptured) {
    return cloud.totalBasesCaptured > local.totalBasesCaptured;
  }
  if (cloud.xp !== local.xp) {
    return cloud.xp > local.xp;
  }
  if (cloud.credits !== local.credits) {
    return cloud.credits > local.credits;
  }
  return false;
}

export async function loadCloudSave(): Promise<CloudSaveRecord | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const path = `userSaves/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'userSaves', user.uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    const updatedRaw = d.updatedAt as { toMillis?: () => number } | undefined;
    const updatedAtMs = typeof updatedRaw?.toMillis === 'function' ? updatedRaw.toMillis() : 0;
    if (
      typeof d.careerJson !== 'string' ||
      typeof d.campaignJson !== 'string' ||
      typeof d.endlessJson !== 'string'
    ) {
      return null;
    }
    return {
      uid: user.uid,
      version: typeof d.version === 'number' ? d.version : 1,
      totalBasesCaptured: typeof d.totalBasesCaptured === 'number' ? d.totalBasesCaptured : 0,
      credits: typeof d.credits === 'number' ? d.credits : 0,
      xp: typeof d.xp === 'number' ? d.xp : 0,
      careerJson: d.careerJson,
      campaignJson: d.campaignJson,
      endlessJson: d.endlessJson,
      updatedAtMs,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    throw err;
  }
}

export async function saveCloudSave(payload: CloudSavePayload): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  if (
    payload.careerJson.length < 2 ||
    payload.careerJson.length > MAX_JSON_BYTES ||
    payload.campaignJson.length < 2 ||
    payload.campaignJson.length > MAX_JSON_BYTES ||
    payload.endlessJson.length < 2 ||
    payload.endlessJson.length > MAX_ENDLESS_BYTES
  ) {
    return false;
  }
  const path = `userSaves/${user.uid}`;
  try {
    await setDoc(doc(db, 'userSaves', user.uid), {
      uid: user.uid,
      version: CLOUD_SAVE_VERSION,
      totalBasesCaptured: clampNonNegInt(payload.totalBasesCaptured, 100000),
      credits: clampNonNegInt(payload.credits, 1000000000),
      xp: clampNonNegInt(payload.xp, 1000000000),
      careerJson: payload.careerJson,
      campaignJson: payload.campaignJson,
      endlessJson: payload.endlessJson,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}
