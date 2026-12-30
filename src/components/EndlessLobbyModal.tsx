import { useCallback, useEffect, useState } from 'react';
import {
  Flame,
  Globe,
  Lock,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  Shield,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { CONTINENTS, CONTINENT_MAP, type ContinentId } from '../sim/continents';
import { getEndlessBossAceProfile, getEndlessTargetWave } from '../sim/gameSettings';
import {
  createSurvivalRoom,
  fetchSurvivalLeaderboard,
  joinSurvivalRoom,
  listOpenSurvivalRooms,
  sanitizeRoomCode,
  signInWithGoogleForOnline,
  signOutOnline,
  type OnlineSquadmate,
  type OnlineSurvivalRoom,
  type SurvivalLeaderboardEntry,
} from '../sim/endlessOnline';

interface EndlessLobbyModalProps {
  open: boolean;
  conqueredCount: number;
  unlockedContinentIdx: number;
  difficultyTier: number;
  bestWave: number;
  firebaseUser: User | null;
  activeRoom: OnlineSurvivalRoom | null;
  squadmates: OnlineSquadmate[];
  onClose: () => void;
  onStartSolo: (continentId: ContinentId, difficultyTier: number) => void;
  onRoomJoined: (room: OnlineSurvivalRoom) => void;
  onHostLaunch: () => void;
  onLeaveRoom: () => void;
}

export function EndlessLobbyModal({
  open,
  conqueredCount,
  unlockedContinentIdx,
  difficultyTier,
  bestWave,
  firebaseUser,
  activeRoom,
  squadmates,
  onClose,
  onStartSolo,
  onRoomJoined,
  onHostLaunch,
  onLeaveRoom,
}: EndlessLobbyModalProps) {
  const [tab, setTab] = useState<'play' | 'leaderboard'>('play');
  const [selectedContinent, setSelectedContinent] = useState<ContinentId>(
    CONTINENTS[Math.min(unlockedContinentIdx, CONTINENTS.length - 1)]?.id || 'north_america'
  );
  const [joinCode, setJoinCode] = useState('');
  const [openRooms, setOpenRooms] = useState<OnlineSurvivalRoom[]>([]);
  const [leaderboard, setLeaderboard] = useState<SurvivalLeaderboardEntry[]>([]);
  const [lbFilter, setLbFilter] = useState<'all' | ContinentId>('all');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isUnlocked = conqueredCount >= CONTINENTS.length;
  const isHost = Boolean(activeRoom && firebaseUser && activeRoom.hostUid === firebaseUser.uid);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const maxIdx = Math.min(unlockedContinentIdx, CONTINENTS.length - 1);
    const curIdx = CONTINENTS.findIndex((c) => c.id === selectedContinent);
    if (curIdx > maxIdx || curIdx < 0) {
      setSelectedContinent(CONTINENTS[maxIdx]?.id || 'north_america');
    }
  }, [open, unlockedContinentIdx, selectedContinent]);

  const refreshRooms = useCallback(async () => {
    if (!firebaseUser) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const list = await listOpenSurvivalRooms();
      setOpenRooms(list);
    } catch {
      setErrorMsg('Could not load open rooms right now.');
    } finally {
      setBusy(false);
    }
  }, [firebaseUser]);

  const refreshLeaderboard = useCallback(async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const list = await fetchSurvivalLeaderboard(25);
      setLeaderboard(list);
    } catch {
      setErrorMsg('Could not load leaderboard right now.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (tab === 'leaderboard') {
      void refreshLeaderboard();
    } else if (firebaseUser && !activeRoom) {
      void refreshRooms();
    }
  }, [open, tab, firebaseUser, activeRoom, refreshLeaderboard, refreshRooms]);

  if (!open) return null;

  const handleGoogleLogin = async () => {
    setBusy(true);
    setErrorMsg(null);
    const ok = await signInWithGoogleForOnline();
    if (!ok) {
      setErrorMsg('Google sign-in was cancelled or blocked.');
    }
    setBusy(false);
  };

  const handleCreateRoom = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await createSurvivalRoom(
        selectedContinent,
        difficultyTier,
        firebaseUser?.displayName || undefined
      );
      onRoomJoined(room);
    } catch {
      setErrorMsg('Failed to create online room. Verify your sign-in and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinCode = async (codeToJoin: string) => {
    const clean = sanitizeRoomCode(codeToJoin);
    if (clean.length < 4) {
      setErrorMsg('Enter a valid 6-character room code.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await joinSurvivalRoom(clean, firebaseUser?.displayName || undefined);
      if (!room) {
        setErrorMsg(`Room "${clean}" was not found or has ended.`);
      } else {
        onRoomJoined(room);
      }
    } catch {
      setErrorMsg('Could not join that room.');
    } finally {
      setBusy(false);
    }
  };

  const filteredLeaderboard =
    lbFilter === 'all' ? leaderboard : leaderboard.filter((e) => e.continentId === lbFilter);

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
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-xl bg-slate-950 border border-amber-500/35 shadow-2xl overflow-hidden text-white">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-gradient-to-r from-amber-950/40 via-slate-900/60 to-slate-950">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
              {isUnlocked ? <Flame className="w-4 h-4 text-amber-300" /> : <Lock className="w-4 h-4 text-slate-400" />}
            </div>
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-amber-100">
                Endless Waves
              </h2>
              <p className="text-[11px] text-slate-400">
                {isUnlocked
                  ? `Tier ${difficultyTier} · Best Wave ${bestWave || 0} · Goal W${getEndlessTargetWave(selectedContinent, difficultyTier)}`
                  : `Locked — Conquer all 7 continents in Battle Mode (${conqueredCount}/7)`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 cursor-pointer"
            aria-label="Close Endless Waves lobby"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Locked State */}
        {!isUnlocked ? (
          <div className="p-6 flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-white/10 flex items-center justify-center">
              <Lock className="w-7 h-7 text-amber-400/80" />
            </div>
            <div className="max-w-md space-y-1.5">
              <div className="text-base font-bold text-white">Campaign Completion Required</div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Defeat all 15 enemy bases and the Continent Ace on every continent in Battle Mode to unlock Endless Waves and Online Co-op.
              </p>
            </div>
            <div className="w-full max-w-sm">
              <div className="flex justify-between text-[11px] font-semibold text-slate-300 mb-1">
                <span>Continents Conquered</span>
                <span className="text-amber-300 font-mono">{conqueredCount} / 7</span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
                  style={{ width: `${Math.min(100, (conqueredCount / 7) * 100)}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-1 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Back to Menu
            </button>
          </div>
        ) : (
          <>
            {/* Tabs */}
            <div className="flex items-center gap-1 px-4 pt-2.5 border-b border-white/10 bg-slate-900/40">
              <button
                type="button"
                onClick={() => setTab('play')}
                className={`px-3 py-2 text-xs font-bold uppercase tracking-wider border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                  tab === 'play'
                    ? 'border-amber-400 text-amber-200'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Play & Co-op
              </button>
              <button
                type="button"
                onClick={() => setTab('leaderboard')}
                className={`px-3 py-2 text-xs font-bold uppercase tracking-wider border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                  tab === 'leaderboard'
                    ? 'border-amber-400 text-amber-200'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" /> Leaderboard
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-4">
              {errorMsg && (
                <div className="px-3 py-2 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              {tab === 'play' ? (
                activeRoom ? (
                  /* Active Online Room Lobby */
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-950/35 border border-emerald-400/35">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                          Squad Room Ready
                        </div>
                        <div className="text-xl font-black font-mono tracking-widest text-white">
                          {activeRoom.roomId}
                        </div>
                        <div className="text-[11px] text-slate-300">
                          {CONTINENT_MAP[activeRoom.continentId]?.name} · Tier {activeRoom.difficultyTier} · Wave {activeRoom.wave}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onLeaveRoom}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-[11px] font-bold uppercase tracking-wider text-rose-200 cursor-pointer"
                      >
                        Leave
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Squadmates ({squadmates.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {squadmates.map((sq) => (
                          <div
                            key={sq.uid}
                            className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/90 border border-white/10"
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-emerald-400" />
                              <span className="text-xs font-semibold text-white">{sq.displayName}</span>
                            </div>
                            <span className="text-[10px] uppercase font-bold tracking-wider text-amber-300">
                              {sq.uid === activeRoom.hostUid ? 'Host' : 'Pilot'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                      {isHost ? (
                        <button
                          type="button"
                          onClick={onHostLaunch}
                          className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-slate-950" /> Launch Waves
                        </button>
                      ) : (
                        <span className="text-xs text-slate-300">
                          Waiting for <strong className="text-white">{activeRoom.hostName}</strong> to launch…
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  /* Solo + Online Setup */
                  <div className="space-y-4">
                    {/* Continent Picker */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                          Theater Ladder (Harder each step)
                        </span>
                        <span className="text-[10px] text-amber-300 font-semibold">
                          Unlocked {Math.min(unlockedContinentIdx + 1, 7)} / 7
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {CONTINENTS.map((cont, idx) => {
                          const unlocked = idx <= unlockedContinentIdx;
                          const active = selectedContinent === cont.id;
                          return (
                            <button
                              key={cont.id}
                              type="button"
                              disabled={!unlocked}
                              onClick={() => setSelectedContinent(cont.id)}
                              className={`px-2 py-2 rounded-lg border text-left transition ${
                                !unlocked
                                  ? 'bg-slate-900/40 border-white/5 text-slate-500 cursor-not-allowed'
                                  : active
                                    ? 'bg-amber-500/20 border-amber-400 text-white cursor-pointer'
                                    : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25 cursor-pointer'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[11px] font-bold truncate">{cont.name}</span>
                                {!unlocked && <Lock className="w-3 h-3 shrink-0" />}
                              </div>
                              <div className="text-[9px] text-slate-400 mt-0.5">
                                Goal W{getEndlessTargetWave(cont.id, difficultyTier)} · {getEndlessBossAceProfile(cont.id).callsign}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Solo Launch */}
                    <div className="flex items-center justify-between p-3 rounded-lg bg-slate-900/80 border border-white/10">
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-sky-400" /> Solo Endless Survival
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Defend all 5 airport bases. Beat Wave {getEndlessTargetWave(selectedContinent, difficultyTier)} to advance.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartSolo(selectedContinent, difficultyTier)}
                        className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-slate-950" /> Play Solo
                      </button>
                    </div>

                    {/* Online Co-op Section */}
                    <div className="p-3 rounded-lg bg-slate-900/70 border border-emerald-500/25 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Globe className="w-4 h-4 text-emerald-400" />
                          <div>
                            <div className="text-xs font-bold text-white">Online Co-op Squad</div>
                            <div className="text-[10px] text-slate-400">
                              Live shared waves across the web
                            </div>
                          </div>
                        </div>
                        {firebaseUser ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-emerald-200 font-semibold max-w-[120px] truncate">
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
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-60"
                          >
                            <LogIn className="w-3.5 h-3.5" /> Sign In (Google)
                          </button>
                        )}
                      </div>

                      {firebaseUser && (
                        <>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCreateRoom()}
                              className="px-3.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-emerald-200 text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                            >
                              Host Room
                            </button>
                            <div className="flex items-center gap-1.5 flex-1 min-w-[190px]">
                              <input
                                type="text"
                                value={joinCode}
                                onChange={(e) => setJoinCode(sanitizeRoomCode(e.target.value))}
                                placeholder="ROOM CODE"
                                maxLength={6}
                                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-mono uppercase tracking-widest text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                              />
                              <button
                                type="button"
                                disabled={busy || joinCode.length < 4}
                                onClick={() => void handleJoinCode(joinCode)}
                                className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
                              >
                                Join
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Open Rooms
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
                            {openRooms.length === 0 ? (
                              <div className="text-[11px] text-slate-500 py-2 text-center border border-dashed border-white/10 rounded-lg">
                                No open rooms right now — host one and share the code!
                              </div>
                            ) : (
                              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                                {openRooms.map((r) => (
                                  <div
                                    key={r.roomId}
                                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-950/80 border border-white/10"
                                  >
                                    <div>
                                      <span className="text-xs font-mono font-bold text-amber-300 mr-2">
                                        {r.roomId}
                                      </span>
                                      <span className="text-[11px] text-white font-semibold">
                                        {r.hostName}
                                      </span>
                                      <span className="text-[10px] text-slate-400 ml-2">
                                        {CONTINENT_MAP[r.continentId]?.name} · W{r.wave} · T{r.difficultyTier}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleJoinCode(r.roomId)}
                                      className="px-2.5 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-[10px] font-bold uppercase text-emerald-200 cursor-pointer"
                                    >
                                      Join
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )
              ) : (
                /* Leaderboard Tab */
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <select
                      value={lbFilter}
                      onChange={(e) => setLbFilter(e.target.value as 'all' | ContinentId)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="all">All Continents</option>
                      {CONTINENTS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void refreshLeaderboard()}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-slate-200 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} /> Refresh
                    </button>
                  </div>

                  {filteredLeaderboard.length === 0 ? (
                    <div className="text-xs text-slate-400 text-center py-8 border border-dashed border-white/10 rounded-lg">
                      No scores posted yet. Sign in with Google and survive a wave to claim #1!
                    </div>
                  ) : (
                    <div className="divide-y divide-white/10 rounded-lg border border-white/10 overflow-hidden bg-slate-900/60">
                      {filteredLeaderboard.map((entry, idx) => (
                        <div key={entry.id} className="flex items-center justify-between px-3 py-2 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-5 text-center font-mono font-black ${
                                idx === 0 ? 'text-amber-300' : idx === 1 ? 'text-slate-200' : idx === 2 ? 'text-orange-300' : 'text-slate-500'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {entry.displayName}{' '}
                                {entry.isCoop && (
                                  <span className="text-[9px] uppercase text-emerald-300 ml-1">Co-op</span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {CONTINENT_MAP[entry.continentId]?.name} · Tier {entry.difficultyTier} · {entry.kills} kills
                              </div>
                            </div>
                          </div>
                          <div className="font-mono font-black text-amber-300 shrink-0">
                            W{entry.highestWave}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
