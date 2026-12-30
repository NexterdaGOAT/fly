import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  Globe,
  HeartHandshake,
  Link2,
  Lock,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  ShieldAlert,
  Swords,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { CONTINENTS, CONTINENT_MAP, type ContinentId } from '../sim/continents';
import {
  sanitizeRoomCode,
  signInWithGoogleForOnline,
  signOutOnline,
} from '../sim/endlessOnline';
import {
  createBattleRoom,
  joinBattleRoom,
  listOpenBattleRooms,
  tallyContinentVotes,
  type BattleRoomVisibility,
  type OnlineBattlePlayer,
  type OnlineBattleRoom,
} from '../sim/onlineBattle';
import {
  createCoopBattleRoom,
  getMyHostedCoopServer,
  joinCoopBattleRoom,
  leaveCoopBattleRoom,
  listOpenCoopBattleRooms,
  type CoopBattlePlayer,
  type CoopBattleRoom,
  type RoomVisibility,
} from '../sim/coopBattle';
import {
  acceptFriendRequest,
  ensureMyFriendCode,
  removeFriendOrRequest,
  sanitizeFriendCode,
  sendFriendRequestByCode,
  type FriendsState,
} from '../sim/friends';
import {
  buildFriendInviteUrl,
  buildServerInviteUrl,
  copyTextToClipboard,
  type PendingInvite,
} from '../sim/inviteLinks';

export interface CloudSaveUiStatus {
  state: 'idle' | 'saving' | 'saved' | 'loading' | 'error';
  label: string;
}

interface OnlineBattleModalProps {
  open: boolean;
  firebaseUser: User | null;
  activeContinentId: ContinentId;
  activeContinentCapturedCodes: string[];
  activeContinentBossDefeated: boolean;
  // PvP Base Race props
  activeRoom: OnlineBattleRoom | null;
  players: OnlineBattlePlayer[];
  onRoomJoined: (room: OnlineBattleRoom) => void;
  onVoteContinent: (continentId: ContinentId) => void;
  onHostLaunch: (winningContinent: ContinentId) => void;
  onToggleRaceVisibility: (visibility: BattleRoomVisibility) => void;
  onLeaveRoom: () => void;
  // Team Co-op Battle props
  activeCoopRoom: CoopBattleRoom | null;
  coopPlayers: CoopBattlePlayer[];
  onCoopRoomJoined: (room: CoopBattleRoom) => void;
  onCoopHostLaunch: () => void;
  onCoopLeaveRoom: () => void;
  onCoopCloseRoom: () => void;
  onCoopResumeSolo: () => void;
  onToggleCoopVisibility: (visibility: RoomVisibility) => void;
  // Friends state
  friendsState: FriendsState;
  // Invite link & Cloud Save
  preferredTab?: 'coop' | 'race' | 'friends';
  pendingInvite?: PendingInvite | null;
  onClearPendingInvite?: () => void;
  cloudSaveStatus?: CloudSaveUiStatus;
  onSaveToCloudNow?: () => void;
  onLoadFromCloudNow?: () => void;
  onClose: () => void;
}

export function OnlineBattleModal({
  open,
  firebaseUser,
  activeContinentId,
  activeContinentCapturedCodes,
  activeContinentBossDefeated,
  activeRoom,
  players,
  onRoomJoined,
  onVoteContinent,
  onHostLaunch,
  onToggleRaceVisibility,
  onLeaveRoom,
  activeCoopRoom,
  coopPlayers,
  onCoopRoomJoined,
  onCoopHostLaunch,
  onCoopLeaveRoom,
  onCoopCloseRoom,
  onCoopResumeSolo,
  onToggleCoopVisibility,
  friendsState,
  preferredTab,
  pendingInvite = null,
  onClearPendingInvite,
  cloudSaveStatus,
  onSaveToCloudNow,
  onLoadFromCloudNow,
  onClose,
}: OnlineBattleModalProps) {
  const [tab, setTab] = useState<'coop' | 'race' | 'friends'>('coop');
  const [coopContinent, setCoopContinent] = useState<ContinentId>(activeContinentId);
  const [coopVis, setCoopVis] = useState<RoomVisibility>('public');
  const [raceVis, setRaceVis] = useState<BattleRoomVisibility>('public');
  const [joinCode, setJoinCode] = useState('');
  const [openRaceRooms, setOpenRaceRooms] = useState<OnlineBattleRoom[]>([]);
  const [openCoopRooms, setOpenCoopRooms] = useState<CoopBattleRoom[]>([]);
  const [myHostedCoop, setMyHostedCoop] = useState<CoopBattleRoom | null>(null);
  const [myFriendCode, setMyFriendCode] = useState<string | null>(null);
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [friendStatusMsg, setFriendStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLinkKey, setCopiedLinkKey] = useState<'coop' | 'race' | 'friend' | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const friendUids = friendsState.accepted.map((f) => f.otherUid);
  const friendUidsKey = friendUids.join(',');

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setFriendStatusMsg(null);
    setCoopContinent(activeContinentId);
    if (pendingInvite) {
      if (pendingInvite.kind === 'friend') {
        setTab('friends');
        setFriendCodeInput(pendingInvite.code);
      } else {
        setTab(pendingInvite.mode);
        setJoinCode(pendingInvite.code);
      }
      return;
    }
    if (activeRoom && !activeCoopRoom) setTab('race');
    else if (activeCoopRoom && !activeRoom) setTab('coop');
    else if (preferredTab) setTab(preferredTab);
  }, [open, activeContinentId, activeRoom, activeCoopRoom, pendingInvite, preferredTab]);

  useEffect(() => {
    if (!open || !firebaseUser) {
      if (!firebaseUser) setMyFriendCode(null);
      return;
    }
    let cancelled = false;
    void ensureMyFriendCode(firebaseUser.displayName || undefined)
      .then((code) => {
        if (!cancelled && code) setMyFriendCode(code);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, firebaseUser]);

  const isRaceHost = Boolean(activeRoom && firebaseUser && activeRoom.hostUid === firebaseUser.uid);
  const isCoopHost = Boolean(
    activeCoopRoom && firebaseUser && activeCoopRoom.hostUid === firebaseUser.uid
  );
  const myRacePlayer = firebaseUser ? players.find((p) => p.uid === firebaseUser.uid) : null;
  const { winner: votedWinner, counts: voteCounts } = tallyContinentVotes(
    players,
    activeRoom?.continentId || 'north_america'
  );

  const refreshRooms = useCallback(async () => {
    if (!firebaseUser) return;
    const fIds = friendUidsKey ? friendUidsKey.split(',').filter(Boolean) : [];
    setBusy(true);
    setErrorMsg(null);
    try {
      if (tab === 'coop' || tab === 'friends') {
        const [list, mine] = await Promise.all([
          listOpenCoopBattleRooms(fIds),
          getMyHostedCoopServer(),
        ]);
        setOpenCoopRooms(list);
        setMyHostedCoop(mine);
      } else {
        const list = await listOpenBattleRooms(fIds);
        setOpenRaceRooms(list);
      }
    } catch {
      setErrorMsg('Could not load open lobbies right now.');
    } finally {
      setBusy(false);
    }
  }, [firebaseUser, tab, friendUidsKey]);

  useEffect(() => {
    if (!open || !firebaseUser) return;
    if ((tab === 'coop' && !activeCoopRoom) || (tab === 'race' && !activeRoom) || tab === 'friends') {
      void refreshRooms();
    }
  }, [open, firebaseUser, tab, activeCoopRoom, activeRoom, refreshRooms]);

  // Auto-process invite link once signed in with Google
  useEffect(() => {
    if (!open || !firebaseUser || !pendingInvite) return;
    const inv = pendingInvite;
    onClearPendingInvite?.();
    if (inv.kind === 'friend') {
      setTab('friends');
      setFriendCodeInput(inv.code);
      setBusy(true);
      void sendFriendRequestByCode(inv.code, firebaseUser.displayName || undefined)
        .then((res) => {
          setFriendStatusMsg({ ok: res.ok, text: res.message });
          if (res.ok) setFriendCodeInput('');
        })
        .finally(() => setBusy(false));
    } else if (inv.mode === 'coop') {
      setTab('coop');
      setBusy(true);
      void joinCoopBattleRoom(inv.code, firebaseUser.displayName || undefined)
        .then((room) => {
          if (!room) setErrorMsg(`Invited Co-op server "${inv.code}" was not found or has ended.`);
          else onCoopRoomJoined(room);
        })
        .catch(() => {
          setErrorMsg(`Could not join invited server "${inv.code}". Add the host as a friend if it is private.`);
        })
        .finally(() => setBusy(false));
    } else {
      setTab('race');
      setBusy(true);
      void joinBattleRoom(inv.code, firebaseUser.displayName || undefined)
        .then((room) => {
          if (!room) setErrorMsg(`Invited Base Race lobby "${inv.code}" was not found or has ended.`);
          else onRoomJoined(room);
        })
        .catch(() => {
          setErrorMsg(`Could not join invited lobby "${inv.code}".`);
        })
        .finally(() => setBusy(false));
    }
  }, [open, firebaseUser, pendingInvite, onClearPendingInvite, onCoopRoomJoined, onRoomJoined]);

  if (!open) return null;

  const copyInviteUrl = async (key: 'coop' | 'race' | 'friend', url: string) => {
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedLinkKey(key);
      window.setTimeout(() => setCopiedLinkKey((cur) => (cur === key ? null : cur)), 2000);
    }
  };

  const handleQuickPlayCoop = async () => {
    if (!firebaseUser) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const fIds = friendUidsKey ? friendUidsKey.split(',').filter(Boolean) : [];
      const [list, mine] = await Promise.all([
        listOpenCoopBattleRooms(fIds),
        getMyHostedCoopServer(),
      ]);
      const publicList = list.filter((r) => r.visibility !== 'friends');
      const target = publicList[0] || mine;
      if (target) {
        const joined = await joinCoopBattleRoom(target.roomId, firebaseUser.displayName || undefined);
        if (joined) {
          onCoopRoomJoined(joined);
          return;
        }
      }
      const seedBases = coopContinent === activeContinentId ? activeContinentCapturedCodes : [];
      const seedBoss = coopContinent === activeContinentId ? activeContinentBossDefeated : false;
      const room = await createCoopBattleRoom(
        coopContinent,
        seedBases,
        seedBoss,
        firebaseUser.displayName || undefined,
        'public'
      );
      setMyHostedCoop(room);
      onCoopRoomJoined(room);
    } catch {
      setErrorMsg('Quick Play could not find or create a Co-op server right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickPlayRace = async () => {
    if (!firebaseUser) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const fIds = friendUidsKey ? friendUidsKey.split(',').filter(Boolean) : [];
      const list = await listOpenBattleRooms(fIds);
      const best =
        list.find((r) => r.status === 'voting' && r.visibility !== 'friends') ||
        list.find((r) => r.visibility !== 'friends');
      if (best) {
        const joined = await joinBattleRoom(best.roomId, firebaseUser.displayName || undefined);
        if (joined) {
          onRoomJoined(joined);
          return;
        }
      }
      const room = await createBattleRoom(firebaseUser.displayName || undefined, 'public');
      onRoomJoined(room);
    } catch {
      setErrorMsg('Quick Play could not find or create a Base Race lobby right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setBusy(true);
    setErrorMsg(null);
    const ok = await signInWithGoogleForOnline();
    if (!ok) {
      setErrorMsg('Google sign-in was cancelled or blocked.');
    }
    setBusy(false);
  };

  const handleCreateCoopRoom = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const seedBases =
        coopContinent === activeContinentId ? activeContinentCapturedCodes : [];
      const seedBoss = coopContinent === activeContinentId ? activeContinentBossDefeated : false;
      const room = await createCoopBattleRoom(
        coopContinent,
        seedBases,
        seedBoss,
        firebaseUser?.displayName || undefined,
        coopVis
      );
      setMyHostedCoop(room);
      onCoopRoomJoined(room);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message.includes('only host 1 server')
          ? err.message
          : 'Failed to create Team Co-op server. Check your sign-in and retry.'
      );
      void refreshRooms();
    } finally {
      setBusy(false);
    }
  };

  const handleCloseHostedCoop = async (roomId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await leaveCoopBattleRoom(roomId, true);
      setMyHostedCoop(null);
      await refreshRooms();
    } catch {
      setErrorMsg('Could not close that server right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinCoopCode = async (raw: string) => {
    const clean = sanitizeRoomCode(raw);
    if (clean.length < 4) {
      setErrorMsg('Enter a valid 6-character server code.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await joinCoopBattleRoom(clean, firebaseUser?.displayName || undefined);
      if (!room) {
        setErrorMsg(`Co-op server "${clean}" was not found or has ended.`);
      } else {
        setTab('coop');
        onCoopRoomJoined(room);
      }
    } catch {
      setErrorMsg(
        `Could not join "${clean}". If it is Friends-Only, add the host as a friend first.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRaceRoom = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await createBattleRoom(firebaseUser?.displayName || undefined, raceVis);
      onRoomJoined(room);
    } catch {
      setErrorMsg('Failed to create Base Race lobby. Check your sign-in and retry.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRaceCode = async (raw: string) => {
    const clean = sanitizeRoomCode(raw);
    if (clean.length < 4) {
      setErrorMsg('Enter a valid 6-character lobby code.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await joinBattleRoom(clean, firebaseUser?.displayName || undefined);
      if (!room) {
        setErrorMsg(`Race lobby "${clean}" was not found or has already ended.`);
      } else {
        onRoomJoined(room);
      }
    } catch {
      setErrorMsg('Could not join that Base Race lobby.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{
        background: 'rgba(2, 6, 23, 0.86)',
        paddingTop: 'max(10px, env(safe-area-inset-top))',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(10px, env(safe-area-inset-left))',
        paddingRight: 'max(10px, env(safe-area-inset-right))',
      }}
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-xl bg-slate-950 border border-sky-400/40 shadow-2xl overflow-hidden text-white">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-white/10 bg-gradient-to-r from-sky-950/55 via-slate-900/65 to-slate-950">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-sky-500/20 border border-sky-400/45 flex items-center justify-center shrink-0">
              {tab === 'coop' ? (
                <HeartHandshake className="w-4 h-4 text-emerald-300" />
              ) : (
                <Swords className="w-4 h-4 text-sky-300" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-sky-100 leading-tight">
                Online Lobbies
              </h2>
              <p className="text-[10px] sm:text-[11px] text-slate-300 truncate">
                {tab === 'coop'
                  ? 'Team Co-op · Your gear · Revive Kits'
                  : tab === 'friends'
                    ? 'Add friends & join their servers'
                    : 'Base Race (PvP) · Starter Gear locked'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 cursor-pointer shrink-0"
            aria-label="Close Online lobbies"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-0.5 sm:gap-1 px-2 sm:px-4 pt-2 border-b border-white/10 bg-slate-900/40">
          <button
            type="button"
            onClick={() => {
              setTab('coop');
              setErrorMsg(null);
            }}
            className={`flex-1 sm:flex-initial justify-center px-2 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider border-b-2 transition cursor-pointer flex items-center gap-1 sm:gap-1.5 whitespace-nowrap ${
              tab === 'coop'
                ? 'border-emerald-400 text-emerald-200'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Co-op</span>
            <span className="hidden sm:inline">Team Co-op</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('race');
              setErrorMsg(null);
            }}
            className={`flex-1 sm:flex-initial justify-center px-2 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider border-b-2 transition cursor-pointer flex items-center gap-1 sm:gap-1.5 whitespace-nowrap ${
              tab === 'race'
                ? 'border-sky-400 text-sky-200'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Swords className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">PvP Race</span>
            <span className="hidden sm:inline">Base Race (PvP)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('friends');
              setErrorMsg(null);
            }}
            className={`flex-1 sm:flex-initial justify-center px-2 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider border-b-2 transition cursor-pointer flex items-center gap-1 sm:gap-1.5 whitespace-nowrap ${
              tab === 'friends'
                ? 'border-amber-400 text-amber-200'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Friends</span>
            {friendsState.incoming.length > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black leading-4">
                {friendsState.incoming.length}
              </span>
            )}
          </button>
        </div>

        <div className="p-3 sm:p-4 overflow-y-auto flex-1 space-y-3 sm:space-y-4">
          {firebaseUser && cloudSaveStatus && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900/90 border border-sky-400/20 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <Cloud className={`w-3.5 h-3.5 shrink-0 ${
                  cloudSaveStatus.state === 'error'
                    ? 'text-rose-400'
                    : cloudSaveStatus.state === 'saved'
                      ? 'text-emerald-400'
                      : 'text-sky-300'
                }`} />
                <span className="font-semibold text-slate-200 truncate">
                  Cloud Save: {cloudSaveStatus.label}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {onSaveToCloudNow && (
                  <button
                    type="button"
                    disabled={cloudSaveStatus.state === 'saving' || cloudSaveStatus.state === 'loading'}
                    onClick={onSaveToCloudNow}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-[10px] font-bold uppercase text-sky-100 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3 h-3" /> Save
                  </button>
                )}
                {onLoadFromCloudNow && (
                  <button
                    type="button"
                    disabled={cloudSaveStatus.state === 'saving' || cloudSaveStatus.state === 'loading'}
                    onClick={onLoadFromCloudNow}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-bold uppercase text-slate-200 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3 h-3" /> Load
                  </button>
                )}
              </div>
            </div>
          )}

          {pendingInvite && !firebaseUser && (
            <div className="px-3 py-2 rounded-lg bg-amber-950/55 border border-amber-400/40 text-xs text-amber-100">
              Sign in with Google below to automatically{' '}
              {pendingInvite.kind === 'friend'
                ? `add friend code ${pendingInvite.code}`
                : `join ${pendingInvite.mode === 'coop' ? 'Team Co-op server' : 'Base Race lobby'} ${pendingInvite.code}`}.
            </div>
          )}

          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {tab === 'coop' ? (
            <>
              {/* Team Co-op Rules Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-emerald-500/20">
                  <div className="font-bold text-emerald-300 uppercase tracking-wide text-[10px] flex items-center gap-1">
                    <UserCheck className="w-3 h-3" /> Use Your Gear
                  </div>
                  <div className="text-slate-300 mt-0.5">Bring all your own planes, tanks, guns & upgrades.</div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-amber-500/25">
                  <div className="font-bold text-amber-300 uppercase tracking-wide text-[10px]">
                    Gold Crate Revive Kits
                  </div>
                  <div className="text-slate-300 mt-0.5">If a teammate falls, grab a Gold Crate to revive them.</div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-sky-500/20">
                  <div className="font-bold text-sky-300 uppercase tracking-wide text-[10px]">
                    Always-Online Resume
                  </div>
                  <div className="text-slate-300 mt-0.5">Resuming stays online — past players can rejoin anytime.</div>
                </div>
              </div>

              {activeCoopRoom ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-emerald-950/35 border border-emerald-400/35">
                    <div>
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                        <span>
                          {activeCoopRoom.status === 'active'
                            ? 'Team Server Live'
                            : 'Team Co-op Server Ready'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] border ${
                            activeCoopRoom.visibility === 'friends'
                              ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                              : 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                          }`}
                        >
                          {activeCoopRoom.visibility === 'friends' ? (
                            <><Lock className="w-2.5 h-2.5" /> Friends Only</>
                          ) : (
                            <><Globe className="w-2.5 h-2.5" /> Public</>
                          )}
                        </span>
                      </div>
                      <div className="text-xl font-black font-mono tracking-widest text-white">
                        {activeCoopRoom.roomId}
                      </div>
                      <div className="text-[11px] text-slate-300">
                        {CONTINENT_MAP[activeCoopRoom.continentId]?.name} ·{' '}
                        {Object.keys(activeCoopRoom.capturedBases).length}/15 bases secured
                        {Object.keys(activeCoopRoom.members || {}).length > 0 &&
                          ` · ${Object.keys(activeCoopRoom.members).length} played`}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void copyInviteUrl(
                            'coop',
                            buildServerInviteUrl(activeCoopRoom.roomId, 'coop')
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-[10px] font-bold uppercase tracking-wider text-emerald-100 cursor-pointer flex items-center gap-1"
                        title="Copy one-click invite link for this server"
                      >
                        {copiedLinkKey === 'coop' ? (
                          <><Check className="w-3 h-3" /> Link Copied</>
                        ) : (
                          <><Link2 className="w-3 h-3" /> Copy Link</>
                        )}
                      </button>
                      {isCoopHost && (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleCoopVisibility(
                              activeCoopRoom.visibility === 'friends' ? 'public' : 'friends'
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-[10px] font-bold uppercase tracking-wider text-amber-100 cursor-pointer flex items-center gap-1"
                          title="Switch between Public and Friends Only"
                        >
                          {activeCoopRoom.visibility === 'friends' ? (
                            <><Globe className="w-3 h-3" /> Make Public</>
                          ) : (
                            <><Lock className="w-3 h-3" /> Friends Only</>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onCoopResumeSolo}
                        className="px-3 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/50 text-[11px] font-bold uppercase tracking-wider text-sky-100 cursor-pointer"
                        title="Keep playing solo while the server stays online for your team"
                      >
                        Resume (Online)
                      </button>
                      <button
                        type="button"
                        onClick={onCoopLeaveRoom}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-[11px] font-bold uppercase tracking-wider text-slate-100 cursor-pointer"
                        title="Leave to menu while keeping the server open"
                      >
                        Leave
                      </button>
                      {isCoopHost && (
                        <button
                          type="button"
                          onClick={onCoopCloseRoom}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-[11px] font-bold uppercase tracking-wider text-rose-200 cursor-pointer"
                          title="Shut down this Co-op server permanently"
                        >
                          Close Server
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Squadmates */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" /> Team ({coopPlayers.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {coopPlayers.map((p) => (
                        <div
                          key={p.uid}
                          className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/90 border border-white/10"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  p.alive ? 'bg-emerald-400' : 'bg-rose-500'
                                }`}
                              />
                              <span className="text-xs font-semibold text-white truncate">
                                {p.displayName}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 pl-4">
                              {p.alive ? 'Active' : 'Downed · needs Revive Kit'} · {p.reviveKits}{' '}
                              {p.reviveKits === 1 ? 'Kit' : 'Kits'}
                            </div>
                          </div>
                          <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-300 shrink-0">
                            {p.uid === activeCoopRoom.hostUid ? 'Host' : 'Ally'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                    {isCoopHost ? (
                      <button
                        type="button"
                        onClick={onCoopHostLaunch}
                        className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-slate-950" /> Launch Team Battle
                      </button>
                    ) : (
                      <span className="text-xs text-slate-300">
                        Waiting for <strong className="text-white">{activeCoopRoom.hostName}</strong> to launch…
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {/* Pick continent to host */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                        Choose Continent to Host
                      </span>
                      <span className="text-[10px] text-emerald-300 font-semibold">
                        {coopContinent === activeContinentId && activeContinentCapturedCodes.length > 0
                          ? `Carries over ${activeContinentCapturedCodes.length}/15 solo bases`
                          : 'Fresh or shared team run'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {CONTINENTS.map((cont) => {
                        const active = coopContinent === cont.id;
                        return (
                          <button
                            key={cont.id}
                            type="button"
                            onClick={() => setCoopContinent(cont.id)}
                            className={`px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                              active
                                ? 'bg-emerald-500/20 border-emerald-400 text-white'
                                : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            <div className="text-[11px] font-bold truncate">{cont.name}</div>
                            <div className="text-[9px] text-slate-400 mt-0.5">
                              {cont.id === activeContinentId
                                ? `${activeContinentCapturedCodes.length}/15 saved`
                                : 'Team theater'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Sign in & Host/Join */}
                  <div className="p-3.5 rounded-lg bg-slate-900/75 border border-emerald-500/25 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Globe className="w-4 h-4 text-emerald-400" />
                        <div>
                          <div className="text-xs font-bold text-white">Team Co-op Lobbies</div>
                          <div className="text-[10px] text-slate-400">
                            Host your campaign or join a friend&apos;s lobby
                          </div>
                        </div>
                      </div>
                      {firebaseUser ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-emerald-200 font-semibold max-w-[140px] truncate">
                            {firebaseUser.displayName || 'Pilot'}
                          </span>
                          <button
                            type="button"
                            onClick={() => void signOutOnline()}
                            className="p-1.5 rounded-md bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 cursor-pointer"
                            title="Sign out"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleGoogleLogin()}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-60"
                        >
                          <LogIn className="w-3.5 h-3.5" /> Sign In (Google)
                        </button>
                      )}
                    </div>

                    {firebaseUser && (
                      <>
                        {myHostedCoop ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-emerald-950/40 border border-emerald-400/40">
                            <div>
                              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                                <span>Your 1 Hosted Server</span>
                                <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] text-white font-mono">
                                  {myHostedCoop.roomId}
                                </span>
                                <span className="text-[9px] text-amber-200">
                                  · {myHostedCoop.visibility === 'friends' ? 'Friends Only' : 'Public'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-300 mt-0.5">
                                {CONTINENT_MAP[myHostedCoop.continentId]?.name} ·{' '}
                                {Object.keys(myHostedCoop.capturedBases).length}/15 bases · Limit: 1 server at a time
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleJoinCoopCode(myHostedCoop.roomId)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black uppercase cursor-pointer"
                              >
                                Resume
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleCloseHostedCoop(myHostedCoop.roomId)}
                                className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-[11px] font-bold uppercase cursor-pointer"
                              >
                                Close
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex rounded-lg overflow-hidden border border-white/15 bg-slate-950 text-[10px] font-bold uppercase">
                              <button
                                type="button"
                                onClick={() => setCoopVis('public')}
                                className={`px-2.5 py-2 flex items-center gap-1 cursor-pointer ${
                                  coopVis === 'public'
                                    ? 'bg-sky-500/25 text-sky-200'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                <Globe className="w-3 h-3" /> Public
                              </button>
                              <button
                                type="button"
                                onClick={() => setCoopVis('friends')}
                                className={`px-2.5 py-2 flex items-center gap-1 cursor-pointer border-l border-white/10 ${
                                  coopVis === 'friends'
                                    ? 'bg-amber-500/25 text-amber-200'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                <Lock className="w-3 h-3" /> Friends
                              </button>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCreateCoopRoom()}
                              className="px-4 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-100 text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                            >
                              Host Server
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleQuickPlayCoop()}
                              className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-60 flex items-center gap-1"
                            >
                              <Zap className="w-3.5 h-3.5" /> Quick Play
                            </button>
                          </div>
                        )}

                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={joinCode}
                            onChange={(e) => setJoinCode(sanitizeRoomCode(e.target.value))}
                            placeholder="SERVER CODE"
                            maxLength={6}
                            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-mono uppercase tracking-widest text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            disabled={busy || joinCode.length < 4}
                            onClick={() => void handleJoinCoopCode(joinCode)}
                            className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
                          >
                            Join
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Online Co-op Servers (Public &amp; Friends)
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void refreshRooms()}
                              className="flex items-center gap-1 text-[10px] text-slate-300 hover:text-white cursor-pointer"
                            >
                              <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} /> Refresh
                            </button>
                          </div>
                          {openCoopRooms.length === 0 ? (
                            <div className="text-[11px] text-slate-500 py-3 text-center border border-dashed border-white/10 rounded-lg">
                              No open Team Co-op servers yet — host one and invite your friends!
                            </div>
                          ) : (
                            <div className="space-y-1.5 max-h-48 overflow-y-auto">
                              {[...openCoopRooms]
                                .sort((a, b) => {
                                  const uid = firebaseUser?.uid || '';
                                  const aMine =
                                    a.hostUid === uid ||
                                    Boolean(a.members?.[uid]) ||
                                    Object.values(a.capturedBases).includes(uid);
                                  const bMine =
                                    b.hostUid === uid ||
                                    Boolean(b.members?.[uid]) ||
                                    Object.values(b.capturedBases).includes(uid);
                                  if (aMine !== bMine) return aMine ? -1 : 1;
                                  return (
                                    Object.keys(b.capturedBases).length -
                                    Object.keys(a.capturedBases).length
                                  );
                                })
                                .map((r) => {
                                  const uid = firebaseUser?.uid || '';
                                  const isHost = r.hostUid === uid;
                                  const playedBefore =
                                    isHost ||
                                    Boolean(r.members?.[uid]) ||
                                    Object.values(r.capturedBases).includes(uid);
                                  const secured = Object.keys(r.capturedBases).length;
                                  const playedCount = Math.max(
                                    Object.keys(r.members || {}).length,
                                    1
                                  );
                                  return (
                                    <div
                                      key={r.roomId}
                                      className={`flex items-center justify-between px-3 py-2 rounded-lg border ${
                                        playedBefore
                                          ? 'bg-emerald-950/35 border-emerald-400/35'
                                          : 'bg-slate-950/80 border-white/10'
                                      }`}
                                    >
                                      <div className="min-w-0 pr-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="text-xs font-mono font-bold text-emerald-300">
                                            {r.roomId}
                                          </span>
                                          <span className="text-[11px] text-white font-semibold truncate">
                                            {r.hostName}
                                          </span>
                                          <span
                                            className={`inline-flex items-center gap-0.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                              r.visibility === 'friends'
                                                ? 'bg-amber-500/20 border-amber-400/35 text-amber-200'
                                                : 'bg-sky-500/15 border-sky-400/30 text-sky-200'
                                            }`}
                                          >
                                            {r.visibility === 'friends' ? (
                                              <><Lock className="w-2.5 h-2.5" /> Friends</>
                                            ) : (
                                              <><Globe className="w-2.5 h-2.5" /> Public</>
                                            )}
                                          </span>
                                          {playedBefore && (
                                            <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-emerald-200">
                                              {isHost ? 'Your Server' : 'Played Before'}
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[10px] text-slate-400 mt-0.5">
                                          {CONTINENT_MAP[r.continentId]?.name} · {secured}/15 bases ·{' '}
                                          {playedCount} played ·{' '}
                                          {r.status === 'active' ? 'Live Online' : 'Lobby'}
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handleJoinCoopCode(r.roomId)}
                                        className={`px-2.5 py-1 rounded-md border text-[10px] font-bold uppercase cursor-pointer shrink-0 ${
                                          playedBefore
                                            ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-300 text-slate-950'
                                            : 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/40 text-emerald-200'
                                        }`}
                                      >
                                        {playedBefore ? 'Resume' : 'Join'}
                                      </button>
                                    </div>
                                  );
                                })}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : tab === 'race' ? (
            /* Base Race (PvP) Tab */
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="font-bold text-sky-300 uppercase tracking-wide text-[10px]">
                    Continent Vote
                  </div>
                  <div className="text-slate-300 mt-0.5">Everyone votes among all 7 continents before drop.</div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="font-bold text-amber-300 uppercase tracking-wide text-[10px] flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3" /> Starter Gear Only
                  </div>
                  <div className="text-slate-300 mt-0.5">Fair fight — saved career gear stays safe.</div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="font-bold text-emerald-300 uppercase tracking-wide text-[10px]">
                    Base Race
                  </div>
                  <div className="text-slate-300 mt-0.5">0 starting bases — no free HQ. First to capture keeps it · +2 troops per base.</div>
                </div>
              </div>

              {activeRoom ? (
                activeRoom.status === 'ended' ? (
                  <div className="p-6 rounded-xl bg-slate-900/90 border border-amber-400/40 text-center space-y-3">
                    <Trophy className="w-10 h-10 text-amber-300 mx-auto" />
                    <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
                      Match Complete · {CONTINENT_MAP[activeRoom.continentId]?.name}
                    </div>
                    <div className="text-2xl font-black text-white">
                      {activeRoom.winnerName ? `${activeRoom.winnerName} Wins!` : 'Battle Ended'}
                    </div>
                    <p className="text-xs text-slate-300">
                      All 15 bases were claimed. Your saved career gear has been restored.
                    </p>
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={onLeaveRoom}
                        className="px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
                      >
                        Return to Lobby
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-sky-950/35 border border-sky-400/35">
                      <div>
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-sky-300">
                          <span>
                            {activeRoom.status === 'active'
                              ? 'Battle In Progress'
                              : 'Continent Voting Open'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] border ${
                              activeRoom.visibility === 'friends'
                                ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                                : 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                            }`}
                          >
                            {activeRoom.visibility === 'friends' ? (
                              <><Lock className="w-2.5 h-2.5" /> Friends Only</>
                            ) : (
                              <><Globe className="w-2.5 h-2.5" /> Public</>
                            )}
                          </span>
                        </div>
                        <div className="text-xl font-black font-mono tracking-widest text-white">
                          {activeRoom.roomId}
                        </div>
                        <div className="text-[11px] text-slate-300">
                          Leading vote:{' '}
                          <strong className="text-amber-300">
                            {CONTINENT_MAP[votedWinner]?.name}
                          </strong>{' '}
                          ({voteCounts[votedWinner] || 0}{' '}
                          {voteCounts[votedWinner] === 1 ? 'vote' : 'votes'})
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void copyInviteUrl(
                              'race',
                              buildServerInviteUrl(activeRoom.roomId, 'race')
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[10px] font-bold uppercase tracking-wider text-sky-100 cursor-pointer flex items-center gap-1"
                          title="Copy one-click invite link for this lobby"
                        >
                          {copiedLinkKey === 'race' ? (
                            <><Check className="w-3 h-3" /> Link Copied</>
                          ) : (
                            <><Link2 className="w-3 h-3" /> Copy Link</>
                          )}
                        </button>
                        {isRaceHost && (
                          <button
                            type="button"
                            onClick={() =>
                              onToggleRaceVisibility(
                                activeRoom.visibility === 'friends' ? 'public' : 'friends'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-[10px] font-bold uppercase tracking-wider text-amber-100 cursor-pointer flex items-center gap-1"
                          >
                            {activeRoom.visibility === 'friends' ? (
                              <><Globe className="w-3 h-3" /> Make Public</>
                            ) : (
                              <><Lock className="w-3 h-3" /> Friends Only</>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onLeaveRoom}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-[11px] font-bold uppercase tracking-wider text-rose-200 cursor-pointer"
                        >
                          Leave
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                          Vote for Next Continent
                        </span>
                        <span className="text-[10px] text-sky-300 font-semibold">
                          Your pick:{' '}
                          {myRacePlayer ? CONTINENT_MAP[myRacePlayer.voteContinent]?.name : '—'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {CONTINENTS.map((cont) => {
                          const votes = voteCounts[cont.id] || 0;
                          const isMyVote = myRacePlayer?.voteContinent === cont.id;
                          const isLeader = votedWinner === cont.id && votes > 0;
                          return (
                            <button
                              key={cont.id}
                              type="button"
                              onClick={() => onVoteContinent(cont.id)}
                              className={`px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                                isMyVote
                                  ? 'bg-sky-500/25 border-sky-400 text-white'
                                  : isLeader
                                    ? 'bg-amber-500/15 border-amber-400/60 text-amber-100 hover:border-amber-300'
                                    : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/30'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[11px] font-bold truncate">{cont.name}</span>
                                {isMyVote && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                              </div>
                              <div className="flex items-center justify-between text-[10px] mt-1">
                                <span
                                  className={
                                    isLeader ? 'text-amber-300 font-semibold' : 'text-slate-400'
                                  }
                                >
                                  {isLeader ? 'Leading' : 'Vote'}
                                </span>
                                <span className="font-mono font-bold text-white">{votes}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" /> Pilots in Lobby ({players.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {players.map((p) => (
                          <div
                            key={p.uid}
                            className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/90 border border-white/10"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                                <span className="text-xs font-semibold text-white truncate">
                                  {p.displayName}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 pl-4">
                                Voted: {CONTINENT_MAP[p.voteContinent]?.name}
                              </div>
                            </div>
                            <span className="text-[10px] uppercase font-bold tracking-wider text-amber-300 shrink-0">
                              {p.uid === activeRoom.hostUid ? 'Host' : 'Rival'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                      {isRaceHost ? (
                        <button
                          type="button"
                          onClick={() => onHostLaunch(votedWinner)}
                          className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-slate-950" /> Start on{' '}
                          {CONTINENT_MAP[votedWinner]?.name}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-300">
                          Waiting for <strong className="text-white">{activeRoom.hostName}</strong>{' '}
                          to launch the match…
                        </span>
                      )}
                    </div>
                  </div>
                )
              ) : (
                <div className="p-3.5 rounded-lg bg-slate-900/75 border border-sky-500/25 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-sky-400" />
                      <div>
                        <div className="text-xs font-bold text-white">Base Race Lobbies</div>
                        <div className="text-[10px] text-slate-400">
                          Open to everyone — starter gear locked
                        </div>
                      </div>
                    </div>
                    {firebaseUser ? (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-sky-200 font-semibold max-w-[140px] truncate">
                          {firebaseUser.displayName || 'Pilot'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void signOutOnline()}
                          className="p-1.5 rounded-md bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 cursor-pointer"
                          title="Sign out"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleGoogleLogin()}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-60"
                      >
                        <LogIn className="w-3.5 h-3.5" /> Sign In (Google)
                      </button>
                    )}
                  </div>

                  {firebaseUser && (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex rounded-lg overflow-hidden border border-white/15 bg-slate-950 text-[10px] font-bold uppercase">
                          <button
                            type="button"
                            onClick={() => setRaceVis('public')}
                            className={`px-2.5 py-2 flex items-center gap-1 cursor-pointer ${
                              raceVis === 'public'
                                ? 'bg-sky-500/25 text-sky-200'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            <Globe className="w-3 h-3" /> Public
                          </button>
                          <button
                            type="button"
                            onClick={() => setRaceVis('friends')}
                            className={`px-2.5 py-2 flex items-center gap-1 cursor-pointer border-l border-white/10 ${
                              raceVis === 'friends'
                                ? 'bg-amber-500/25 text-amber-200'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            <Lock className="w-3 h-3" /> Friends
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCreateRaceRoom()}
                          className="px-4 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-100 text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                        >
                          Host Race Lobby
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleQuickPlayRace()}
                          className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-60 flex items-center gap-1"
                        >
                          <Zap className="w-3.5 h-3.5" /> Quick Play
                        </button>
                        <div className="flex items-center gap-1.5 flex-1 min-w-[190px]">
                          <input
                            type="text"
                            value={joinCode}
                            onChange={(e) => setJoinCode(sanitizeRoomCode(e.target.value))}
                            placeholder="LOBBY CODE"
                            maxLength={6}
                            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-mono uppercase tracking-widest text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                          />
                          <button
                            type="button"
                            disabled={busy || joinCode.length < 4}
                            onClick={() => void handleJoinRaceCode(joinCode)}
                            className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
                          >
                            Join
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Open Base Race Lobbies
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void refreshRooms()}
                            className="flex items-center gap-1 text-[10px] text-slate-300 hover:text-white cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} /> Refresh
                          </button>
                        </div>
                        {openRaceRooms.length === 0 ? (
                          <div className="text-[11px] text-slate-500 py-3 text-center border border-dashed border-white/10 rounded-lg">
                            No open Base Race lobbies yet — host one and invite your friends!
                          </div>
                        ) : (
                          <div className="space-y-1.5 max-h-40 overflow-y-auto">
                            {openRaceRooms.map((r) => {
                              const claimed = Object.keys(r.baseOwners).length;
                              return (
                                <div
                                  key={r.roomId}
                                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950/80 border border-white/10"
                                >
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-mono font-bold text-sky-300">
                                      {r.roomId}
                                    </span>
                                    <span className="text-[11px] text-white font-semibold">
                                      {r.hostName}
                                    </span>
                                    <span
                                      className={`inline-flex items-center gap-0.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                        r.visibility === 'friends'
                                          ? 'bg-amber-500/20 border-amber-400/35 text-amber-200'
                                          : 'bg-sky-500/15 border-sky-400/30 text-sky-200'
                                      }`}
                                    >
                                      {r.visibility === 'friends' ? (
                                        <><Lock className="w-2.5 h-2.5" /> Friends</>
                                      ) : (
                                        <><Globe className="w-2.5 h-2.5" /> Public</>
                                      )}
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      {r.status === 'voting'
                                        ? 'Voting'
                                        : `${CONTINENT_MAP[r.continentId]?.name} · ${claimed}/15 bases`}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleJoinRaceCode(r.roomId)}
                                    className="px-2.5 py-1 rounded-md bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[10px] font-bold uppercase text-sky-200 cursor-pointer"
                                  >
                                    Join
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            /* Friends Tab */
            <div className="space-y-3.5">
              {!firebaseUser ? (
                <div className="p-6 rounded-xl bg-slate-900/80 border border-white/10 text-center space-y-3">
                  <Users className="w-9 h-9 text-amber-300 mx-auto" />
                  <div className="text-sm font-bold text-white">Sign in to use Friends</div>
                  <p className="text-xs text-slate-400">
                    Share your Friend Code to play on Friends-Only servers or jump into your squad&apos;s live server anytime.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleGoogleLogin()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-60"
                  >
                    <LogIn className="w-3.5 h-3.5" /> Sign In (Google)
                  </button>
                </div>
              ) : (
                <>
                  {/* Your Friend Code */}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-amber-950/30 border border-amber-400/35">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                        Your Friend Code
                      </div>
                      <div className="text-xl font-black font-mono tracking-widest text-white">
                        {myFriendCode || '••••••'}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!myFriendCode}
                        onClick={() => {
                          if (!myFriendCode) return;
                          void copyTextToClipboard(myFriendCode);
                          setCopiedCode(true);
                          window.setTimeout(() => setCopiedCode(false), 1800);
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/45 text-amber-100 text-xs font-bold uppercase cursor-pointer"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedCode ? 'Copied' : 'Copy Code'}
                      </button>
                      <button
                        type="button"
                        disabled={!myFriendCode}
                        onClick={() => {
                          if (!myFriendCode) return;
                          void copyInviteUrl('friend', buildFriendInviteUrl(myFriendCode));
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-100 text-xs font-bold uppercase cursor-pointer"
                      >
                        {copiedLinkKey === 'friend' ? (
                          <><Check className="w-3.5 h-3.5" /> Link Copied</>
                        ) : (
                          <><Link2 className="w-3.5 h-3.5" /> Friend Link</>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Add Friend */}
                  <div className="p-3 rounded-lg bg-slate-900/75 border border-white/10 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5 text-amber-300" /> Add Friend by Code
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={friendCodeInput}
                        onChange={(e) => setFriendCodeInput(sanitizeFriendCode(e.target.value))}
                        placeholder="ENTER FRIEND CODE"
                        maxLength={8}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-mono uppercase tracking-widest text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        disabled={busy || friendCodeInput.length < 4}
                        onClick={() => {
                          setBusy(true);
                          setFriendStatusMsg(null);
                          void sendFriendRequestByCode(
                            friendCodeInput,
                            firebaseUser.displayName || undefined
                          )
                            .then((res) => {
                              setFriendStatusMsg({ ok: res.ok, text: res.message });
                              if (res.ok) setFriendCodeInput('');
                            })
                            .finally(() => setBusy(false));
                        }}
                        className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
                      >
                        Add
                      </button>
                    </div>
                    {friendStatusMsg && (
                      <div
                        className={`text-[11px] px-2.5 py-1.5 rounded border ${
                          friendStatusMsg.ok
                            ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-200'
                            : 'bg-rose-950/60 border-rose-400/40 text-rose-200'
                        }`}
                      >
                        {friendStatusMsg.text}
                      </div>
                    )}
                  </div>

                  {/* Incoming Requests */}
                  {friendsState.incoming.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Friend Requests ({friendsState.incoming.length})
                      </div>
                      <div className="space-y-1.5">
                        {friendsState.incoming.map((req) => (
                          <div
                            key={req.pairId}
                            className="flex items-center justify-between px-3 py-2 rounded-lg bg-amber-950/25 border border-amber-400/35"
                          >
                            <span className="text-xs font-semibold text-white">{req.otherName}</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void acceptFriendRequest(req.pairId)}
                                className="px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-black uppercase cursor-pointer"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => void removeFriendOrRequest(req.pairId)}
                                className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-slate-300 text-[10px] font-bold uppercase cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Friends List */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Friends ({friendsState.accepted.length})
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void refreshRooms()}
                        className="flex items-center gap-1 text-[10px] text-slate-300 hover:text-white cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} /> Refresh Servers
                      </button>
                    </div>
                    {friendsState.accepted.length === 0 ? (
                      <div className="text-[11px] text-slate-500 py-3 text-center border border-dashed border-white/10 rounded-lg">
                        No friends yet — share your Friend Code or add one above!
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {friendsState.accepted.map((f) => {
                          const hostedServer = openCoopRooms.find((r) => r.hostUid === f.otherUid);
                          return (
                            <div
                              key={f.pairId}
                              className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950/80 border border-white/10"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white truncate">
                                  {f.otherName}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {hostedServer
                                    ? `Hosting ${hostedServer.roomId} · ${CONTINENT_MAP[hostedServer.continentId]?.name} (${hostedServer.visibility === 'friends' ? 'Friends' : 'Public'})`
                                    : 'No active Co-op server'}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {hostedServer && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleJoinCoopCode(hostedServer.roomId)}
                                    className="px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-black uppercase cursor-pointer"
                                  >
                                    Join
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void removeFriendOrRequest(f.pairId)}
                                  className="p-1.5 rounded-md bg-white/5 hover:bg-rose-500/25 text-slate-400 hover:text-rose-200 cursor-pointer"
                                  title="Remove friend"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Outgoing Requests */}
                  {friendsState.outgoing.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Sent Requests ({friendsState.outgoing.length})
                      </div>
                      <div className="space-y-1">
                        {friendsState.outgoing.map((req) => (
                          <div
                            key={req.pairId}
                            className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-900/60 border border-white/5 text-xs"
                          >
                            <span className="text-slate-300">{req.otherName} · Pending</span>
                            <button
                              type="button"
                              onClick={() => void removeFriendOrRequest(req.pairId)}
                              className="text-[10px] text-slate-400 hover:text-rose-300 font-bold uppercase cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
