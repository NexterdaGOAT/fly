import { Car, HeartHandshake, Plane, Shield, User } from 'lucide-react';
import type { PlayMode } from '../sim/combatTypes';
import type { MatchFeedItem } from '../sim/matchFeed';
import { toCssHex } from '../sim/liveryColors';

export interface ScoreboardRow {
  uid: string;
  displayName: string;
  mode: PlayMode;
  kills: number;
  bases: number;
  reviveKits?: number;
  hpPct: number;
  alive: boolean;
  isMe: boolean;
  isHost: boolean;
  paintHex?: number;
}

interface OnlineScoreboardProps {
  open: boolean;
  variant: 'race' | 'coop';
  roomId: string;
  continentName: string;
  rows: ScoreboardRow[];
  feed: MatchFeedItem[];
}

function ModeIcon({ mode }: { mode: PlayMode }) {
  if (mode === 'car') return <Car className="w-3.5 h-3.5 text-amber-300 shrink-0" />;
  if (mode === 'foot') return <User className="w-3.5 h-3.5 text-emerald-300 shrink-0" />;
  return <Plane className="w-3.5 h-3.5 text-sky-300 shrink-0" />;
}

export function OnlineScoreboard({
  open,
  variant,
  roomId,
  continentName,
  rows,
  feed,
}: OnlineScoreboardProps) {
  const sorted = [...rows].sort((a, b) => {
    if (variant === 'race' && b.bases !== a.bases) return b.bases - a.bases;
    return b.kills - a.kills;
  });

  return (
    <>
      {/* Live Match Feed (always subtle top-left under header when events happen) */}
      {feed.length > 0 && (
        <div
          className="pointer-events-none fixed left-2.5 sm:left-3 top-[calc(max(10px,env(safe-area-inset-top))+104px)] sm:top-24 z-30 flex flex-col gap-1 sm:gap-1.5 max-w-[calc(100vw-110px)] sm:max-w-[290px]"
        >
          {feed.slice(-4).map((item) => (
            <div
              key={item.id}
              className={`px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg border text-[10px] sm:text-[11px] font-semibold leading-snug shadow-lg ${
                item.tone === 'rival'
                  ? 'border-purple-400/50 text-purple-100'
                  : item.tone === 'revive'
                    ? 'border-amber-400/60 text-amber-100'
                    : item.tone === 'boss'
                      ? 'border-rose-400/60 text-rose-100'
                      : 'border-sky-400/50 text-sky-100'
              }`}
              style={{ background: 'rgba(8, 15, 25, 0.9)' }}
            >
              {item.text}
            </div>
          ))}
        </div>
      )}

      {/* Hold/Toggle Tab Scoreboard */}
      {open && (
        <div
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center"
          style={{
            paddingTop: 'max(10px, env(safe-area-inset-top))',
            paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
            paddingLeft: 'max(10px, env(safe-area-inset-left))',
            paddingRight: 'max(10px, env(safe-area-inset-right))',
          }}
        >
          <div
            className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-xl border border-white/20 shadow-2xl text-white"
            style={{ background: 'rgba(8, 14, 24, 0.95)' }}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                {variant === 'coop' ? (
                  <HeartHandshake className="w-4 h-4 text-emerald-300" />
                ) : (
                  <Shield className="w-4 h-4 text-sky-300" />
                )}
                <div>
                  <h3 className="font-display text-sm font-bold text-white leading-none">
                    {variant === 'coop' ? 'Team Co-op Scoreboard' : 'Base Race Scoreboard'}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {continentName} · Server {roomId}
                  </p>
                </div>
              </div>
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                Tab to close
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] text-slate-400">
                    <th className="py-2 pl-4 pr-2 font-semibold">#</th>
                    <th className="py-2 px-2 font-semibold">Pilot</th>
                    <th className="py-2 px-2 font-semibold">Status</th>
                    {variant === 'race' ? (
                      <th className="py-2 px-2 font-semibold text-right">Bases</th>
                    ) : (
                      <th className="py-2 px-2 font-semibold text-right">Kits</th>
                    )}
                    <th className="py-2 pl-2 pr-4 font-semibold text-right">Kills</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {sorted.map((row, idx) => (
                    <tr
                      key={row.uid}
                      className={row.isMe ? 'bg-sky-500/12' : ''}
                    >
                      <td className="py-2 pl-4 pr-2 font-mono tabular-nums text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm border border-white/25 shrink-0"
                            style={{
                              backgroundColor: row.paintHex !== undefined
                                ? toCssHex(row.paintHex)
                                : variant === 'race' && !row.isMe
                                  ? '#c084fc'
                                  : '#38bdf8',
                            }}
                            aria-hidden="true"
                          />
                          <ModeIcon mode={row.mode} />
                          <span className={`font-semibold truncate max-w-[160px] ${row.isMe ? 'text-sky-200' : 'text-white'}`}>
                            {row.displayName}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {row.isMe ? 'You' : row.isHost ? 'Host' : ''}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span className={`text-[11px] font-mono tabular-nums ${row.alive ? 'text-emerald-300' : 'text-amber-300'}`}>
                          {row.alive ? `${Math.round(row.hpPct)}% HP` : 'Downed'}
                        </span>
                      </td>
                      {variant === 'race' ? (
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-amber-200">
                          {row.bases}
                        </td>
                      ) : (
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-amber-200">
                          {row.reviveKits ?? 0}
                        </td>
                      )}
                      <td className="py-2 pl-2 pr-4 text-right font-mono tabular-nums font-semibold text-white">
                        {row.kills}
                      </td>
                    </tr>
                  ))}
                  {sorted.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400 text-xs">
                        Waiting for players to sync…
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
