import { useState } from 'react';
import { Award, Check, Coins, Shield, Sparkles, Star, Target, Wrench, X } from 'lucide-react';
import {
  LIVERIES,
  MEDAL_DEFS,
  UPGRADE_DEFS,
  getRankInfo,
  getUpgradeCost,
  type CareerStats,
  type LiveryId,
  type UpgradeKey,
} from '../sim/progression';

interface ArmoryModalProps {
  career: CareerStats;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onSelectOrBuyLivery: (id: LiveryId) => void;
  onClose: () => void;
}

export function ArmoryModal({
  career,
  onBuyUpgrade,
  onSelectOrBuyLivery,
  onClose,
}: ArmoryModalProps) {
  const [tab, setTab] = useState<'armory' | 'missions' | 'career'>('armory');
  const rank = getRankInfo(career.xp);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060c14]/88 p-4">
      <div
        className="w-full max-w-4xl rounded-2xl border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        style={{ background: 'rgba(10, 18, 28, 0.96)' }}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Award className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight flex items-center gap-2">
                <span>Command HQ</span>
                <span className="font-mono-num text-[11px] font-semibold text-amber-300 border border-amber-400/40 rounded px-1.5 py-0.5">
                  War Tier {career.warTier}
                </span>
              </h2>
              <p className="text-xs text-slate-300">
                Lv.{rank.level} {rank.title} · {career.worldSweeps} World {career.worldSweeps === 1 ? 'Sweep' : 'Sweeps'} · {career.medals.length}/{MEDAL_DEFS.length} Medals
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/40 bg-amber-500/12 font-mono-num text-sm font-semibold text-amber-200">
              <Coins className="w-4 h-4 text-amber-300" />
              {career.credits.toLocaleString()} CR
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-white/15 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close Command HQ"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* XP Bar */}
        <div className="px-5 py-2 border-b border-white/10 bg-[#08121f] flex items-center gap-3 text-[11px]">
          <span className="font-mono-num text-sky-300 font-semibold shrink-0">Lv.{rank.level}</span>
          <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-sky-400 transition-all duration-300" style={{ width: `${rank.pct}%` }} />
          </div>
          <span className="font-mono-num text-slate-400 shrink-0">
            {rank.xpIntoLevel}/{rank.xpForNextLevel} XP
          </span>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 border-b border-white/10">
          {[
            { id: 'armory' as const, label: 'Armory & Liveries', icon: Wrench },
            { id: 'missions' as const, label: `Missions (${career.missions.length})`, icon: Target },
            { id: 'career' as const, label: `Medals & Career (${career.medals.length}/${MEDAL_DEFS.length})`, icon: Shield },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 text-white'
                    : 'border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {tab === 'armory' && (
            <div className="flex flex-col gap-5">
              {/* 5 Permanent Upgrade Tracks */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {UPGRADE_DEFS.map((def) => {
                  const lvl = career.upgrades[def.key] || 0;
                  const maxed = lvl >= def.maxLevel;
                  const cost = getUpgradeCost(def, lvl);
                  const canAfford = career.credits >= cost;

                  return (
                    <div
                      key={def.key}
                      className="rounded-xl border border-white/12 bg-white/5 p-3.5 flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display font-semibold text-sm text-white">{def.name}</h3>
                          <p className="text-[11px] text-slate-400 mt-0.5">{def.desc}</p>
                        </div>
                        <span className="font-mono-num text-[11px] text-sky-300 shrink-0">
                          {def.perLevelLabel}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div className="flex items-center gap-1">
                          {Array.from({ length: def.maxLevel }).map((_, i) => (
                            <div
                              key={i}
                              className={`h-2 w-6 rounded-sm ${i < lvl ? 'bg-sky-400' : 'bg-white/12'}`}
                            />
                          ))}
                          <span className="font-mono-num text-[11px] text-slate-400 ml-1.5">
                            {lvl}/{def.maxLevel}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={maxed || !canAfford}
                          onClick={() => onBuyUpgrade(def.key)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold font-mono-num cursor-pointer disabled:cursor-not-allowed ${
                            maxed
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                              : canAfford
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                : 'bg-white/10 text-slate-500 border border-white/10'
                          }`}
                        >
                          {maxed ? 'MAXED' : `${cost} CR`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Aircraft Squadron Liveries */}
              <div className="pt-3 border-t border-white/10">
                <div className="flex items-center gap-2 mb-2.5">
                  <Sparkles className="w-4 h-4 text-sky-300" />
                  <h3 className="font-display font-semibold text-sm text-white">Squadron Liveries</h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {LIVERIES.map((liv) => {
                    const owned = career.ownedLiveries.includes(liv.id);
                    const active = career.activeLivery === liv.id;
                    const canBuy = career.credits >= liv.cost;

                    return (
                      <button
                        key={liv.id}
                        type="button"
                        disabled={!owned && !canBuy}
                        onClick={() => onSelectOrBuyLivery(liv.id)}
                        className={`rounded-lg border p-2.5 text-left cursor-pointer disabled:cursor-not-allowed transition-colors ${
                          active
                            ? 'border-sky-400 bg-sky-500/18 text-white'
                            : owned
                              ? 'border-white/15 bg-white/5 text-slate-200 hover:border-white/35'
                              : canBuy
                                ? 'border-amber-400/40 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20'
                                : 'border-white/10 bg-white/5 text-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span
                            className="w-5 h-5 rounded-full border border-white/30"
                            style={{ backgroundColor: liv.swatch }}
                          />
                          {active && <Check className="w-3.5 h-3.5 text-sky-300" />}
                        </div>
                        <div className="text-[11px] font-semibold leading-tight">{liv.name}</div>
                        <div className="font-mono-num text-[10px] text-slate-400 mt-0.5">
                          {active ? 'Equipped' : owned ? 'Owned' : liv.unlockNote}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'missions' && (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-slate-400">
                Active tactical contracts automatically pay out Credits & XP and rotate in new bounties as you finish them.
              </p>
              {career.missions.map((m) => {
                const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-white/12 bg-white/5 p-4 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-display font-semibold text-sm text-white">{m.title}</h3>
                      <span className="font-mono-num text-xs text-amber-300 shrink-0">
                        +{m.rewardCredits} CR · +{m.rewardXp} XP
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 rounded-full bg-white/12 overflow-hidden">
                        <div className="h-full bg-amber-400 transition-all duration-200" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="font-mono-num text-xs text-slate-300 w-12 text-right">
                        {m.progress}/{m.target}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div className="text-[11px] text-slate-400 pt-1">
                Total Contracts Completed: <strong className="text-white font-mono-num">{career.missionsCompleted}</strong>
              </div>
            </div>
          )}

          {tab === 'career' && (
            <div className="flex flex-col gap-4">
              {/* Career Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: 'Total Kills', value: career.totalKills },
                  { label: 'Best Streak', value: career.bestStreak },
                  { label: 'Bases Captured', value: career.totalBasesCaptured },
                  { label: 'Boss Aces Down', value: career.bossKills },
                  { label: 'Air Kills', value: career.airKills },
                  { label: 'Car Kills', value: career.carKills },
                  { label: 'Foot Kills', value: career.footKills },
                  { label: 'Theater Wins', value: career.totalWins },
                ].map((st) => (
                  <div key={st.label} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2.5">
                    <div className="text-[10px] text-slate-400">{st.label}</div>
                    <div className="font-mono-num text-xl font-bold text-white mt-0.5">{st.value}</div>
                  </div>
                ))}
              </div>

              {/* Medals Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {MEDAL_DEFS.map((med) => {
                  const unlocked = career.medals.includes(med.id);
                  return (
                    <div
                      key={med.id}
                      className={`rounded-lg border p-3 flex items-start gap-2.5 ${
                        unlocked
                          ? 'border-amber-400/55 bg-amber-500/12'
                          : 'border-white/10 bg-white/5 opacity-60'
                      }`}
                    >
                      <Star
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          unlocked ? 'text-amber-300 fill-amber-300' : 'text-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{med.name}</div>
                        <div className="text-[10px] text-slate-300 mt-0.5 leading-snug">{med.desc}</div>
                        <div className="font-mono-num text-[9px] text-amber-200/85 mt-1">
                          {unlocked ? 'EARNED' : `Reward: +${med.rewardCredits} CR · +${med.rewardXp} XP`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
