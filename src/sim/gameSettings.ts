import type { ContinentId } from './continents';

export type GraphicsPreset = 'low' | 'balanced' | 'high' | 'ultra';
export type ViewDistanceMode = 'short' | 'medium' | 'far';

export interface GameSettings {
  graphicsPreset: GraphicsPreset;
  pixelRatioScale: number; // 0.75..1.5
  shadowsEnabled: boolean;
  trafficDensity: number; // 0 | 0.5 | 1
  viewDistance: ViewDistanceMode;
  fov: number; // 58..88
  mouseSensitivity: number; // 0.4..2.0
  controllerSensitivity: number; // 0.4..2.0
  invertPitch: boolean;
  screenShake: boolean;
  rumbleEnabled: boolean;
  showBriefings: boolean;
  masterVolume: number; // 0..1
  engineVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
}

export const GRAPHICS_PRESET_DEFAULTS: Record<
  GraphicsPreset,
  Pick<GameSettings, 'pixelRatioScale' | 'shadowsEnabled' | 'trafficDensity' | 'viewDistance'>
> = {
  low: { pixelRatioScale: 0.85, shadowsEnabled: false, trafficDensity: 0, viewDistance: 'short' },
  balanced: { pixelRatioScale: 1.0, shadowsEnabled: true, trafficDensity: 0.5, viewDistance: 'medium' },
  high: { pixelRatioScale: 1.25, shadowsEnabled: true, trafficDensity: 1, viewDistance: 'far' },
  ultra: { pixelRatioScale: 1.5, shadowsEnabled: true, trafficDensity: 1, viewDistance: 'far' },
};

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  graphicsPreset: 'balanced',
  pixelRatioScale: 1.0,
  shadowsEnabled: true,
  trafficDensity: 0.5,
  viewDistance: 'medium',
  fov: 68,
  mouseSensitivity: 1.0,
  controllerSensitivity: 1.0,
  invertPitch: false,
  screenShake: true,
  rumbleEnabled: true,
  showBriefings: true,
  masterVolume: 0.78,
  engineVolume: 0.75,
  sfxVolume: 0.9,
  musicVolume: 0.55,
};

const SETTINGS_STORAGE_KEY = 'skyline_settings_v1';

export function loadGameSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GAME_SETTINGS };
    const p = JSON.parse(raw) as Partial<GameSettings> | null;
    if (!p || typeof p !== 'object') return { ...DEFAULT_GAME_SETTINGS };
    const preset: GraphicsPreset =
      p.graphicsPreset === 'low' || p.graphicsPreset === 'balanced' || p.graphicsPreset === 'high' || p.graphicsPreset === 'ultra'
        ? p.graphicsPreset
        : DEFAULT_GAME_SETTINGS.graphicsPreset;
    const viewDistance: ViewDistanceMode =
      p.viewDistance === 'short' || p.viewDistance === 'medium' || p.viewDistance === 'far'
        ? p.viewDistance
        : DEFAULT_GAME_SETTINGS.viewDistance;
    const clamp = (v: unknown, min: number, max: number, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    return {
      graphicsPreset: preset,
      pixelRatioScale: clamp(p.pixelRatioScale, 0.75, 1.5, DEFAULT_GAME_SETTINGS.pixelRatioScale),
      shadowsEnabled: typeof p.shadowsEnabled === 'boolean' ? p.shadowsEnabled : DEFAULT_GAME_SETTINGS.shadowsEnabled,
      trafficDensity: clamp(p.trafficDensity, 0, 1, DEFAULT_GAME_SETTINGS.trafficDensity),
      viewDistance,
      fov: clamp(p.fov, 58, 88, DEFAULT_GAME_SETTINGS.fov),
      mouseSensitivity: clamp(p.mouseSensitivity, 0.4, 2.0, DEFAULT_GAME_SETTINGS.mouseSensitivity),
      controllerSensitivity: clamp(p.controllerSensitivity, 0.4, 2.0, DEFAULT_GAME_SETTINGS.controllerSensitivity),
      invertPitch: typeof p.invertPitch === 'boolean' ? p.invertPitch : DEFAULT_GAME_SETTINGS.invertPitch,
      screenShake: typeof p.screenShake === 'boolean' ? p.screenShake : DEFAULT_GAME_SETTINGS.screenShake,
      rumbleEnabled: typeof p.rumbleEnabled === 'boolean' ? p.rumbleEnabled : DEFAULT_GAME_SETTINGS.rumbleEnabled,
      showBriefings: typeof p.showBriefings === 'boolean' ? p.showBriefings : DEFAULT_GAME_SETTINGS.showBriefings,
      masterVolume: clamp(p.masterVolume, 0, 1, DEFAULT_GAME_SETTINGS.masterVolume),
      engineVolume: clamp(p.engineVolume, 0, 1, DEFAULT_GAME_SETTINGS.engineVolume),
      sfxVolume: clamp(p.sfxVolume, 0, 1, DEFAULT_GAME_SETTINGS.sfxVolume),
      musicVolume: clamp(p.musicVolume, 0, 1, DEFAULT_GAME_SETTINGS.musicVolume),
    };
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
}

export function saveGameSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export interface BossAceProfile {
  callsign: string;
  title: string;
  squad: string;
  briefing: string;
  chapterLabel: string;
  operationName: string;
  storyHook: string;
  intelObjective: string;
  victoryReport: string;
}

export const CONTINENT_BOSS_ACES: Record<ContinentId, BossAceProfile> = {
  north_america: {
    callsign: 'VIPER-1',
    title: 'Iron Horizon Lead',
    squad: 'Redwood Intercept Wing',
    chapterLabel: 'Act 1 of 7',
    operationName: 'Operation First Light',
    storyHook:
      'At dawn, the Iron Horizon Directorate seized 15 coastal and mountain relay bases across North America to blind our air defense network. Retake the relays and bring down their wing leader Viper-1 before they lock down the northern skies.',
    intelObjective: 'Follow the amber waypoint marker to clear the nearest enemy base first, then intercept Viper-1.',
    briefing: 'Break the coastal AA ring and secure downtown skies before Viper-1 scrambles over the ridge.',
    victoryReport:
      'North America is back online. Decrypted flight logs from Viper-1 reveal a supply corridor feeding deeper south into the Amazon Basin.',
  },
  south_america: {
    callsign: 'CONDOR-09',
    title: 'Andean Striker',
    squad: 'Emerald Canopy Group',
    chapterLabel: 'Act 2 of 7',
    operationName: 'Operation Canopy Break',
    storyHook:
      'Viper-1’s logs led us to hidden fuel depots carved beneath the Amazon fog and guarded by the Andean Striker, Condor-09. Cut their southern supply line base by base to starve the Directorate’s Atlantic fleet.',
    intelObjective: 'Track the gold beacon through the haze to secure each depot, then shoot down Condor-09.',
    briefing: 'High-altitude turbulence favors agile jets. Push through river valleys and neutralize Condor-09.',
    victoryReport:
      'With Condor-09 downed and the southern depots ours, the Directorate has shifted its command relays across the ocean to Europe.',
  },
  europe: {
    callsign: 'FALKE-7',
    title: 'Alpine Duelist',
    squad: 'White Peak Squadron',
    chapterLabel: 'Act 3 of 7',
    operationName: 'Operation Iron Fjord',
    storyHook:
      'The Directorate’s veteran armor division has fortified Europe’s northern fjords and city hubs behind radar walls. Pair air strikes with armor pushes to shatter their command net and duel Falke-7 above the peaks.',
    intelObjective: 'Use the waypoint chevron to hit enemy bases in sequence, breaching with Tank (2) and Foot (3) for raid bonuses.',
    briefing: 'Dense urban blocks and fortified mountain citadels demand tight armor-air coordination.',
    victoryReport:
      'Europe’s airspace is liberated. Satellite intercepts pinpoint the Directorate’s drone foundry operating out of North Africa.',
  },
  africa: {
    callsign: 'MIRAGE-X',
    title: 'Dune Sovereign',
    squad: 'Solar Lance Command',
    chapterLabel: 'Act 4 of 7',
    operationName: 'Operation Solar Lance',
    storyHook:
      'Beneath the Sahara sun, Mirage-X commands a desert bastion feeding autonomous interceptors to every front. Push across the mainland dunes first, then strike the offshore islands to shut the foundry down.',
    intelObjective: 'Follow the compass diamond from mainland bases to the outer islands, then eliminate Mirage-X.',
    briefing: 'Clear mainland strongholds first, then launch amphibious strikes across the offshore island chain.',
    victoryReport:
      'The desert foundry is silent. A final high-altitude carrier signal confirms the Directorate’s elite wing is massing over Asia.',
  },
  asia: {
    callsign: 'KAZE-ZERO',
    title: 'Typhoon Ace',
    squad: 'Crimson Lotus Wing',
    chapterLabel: 'Act 5 of 7',
    operationName: 'Operation Dragon Gate',
    storyHook:
      'The Directorate’s finest interceptors guard Jade Bay and the Dragon Pass under Kaze-Zero’s command. Watch your flare cooldown as you break their layered radar grid and reclaim the eastern strongholds.',
    intelObjective: 'Clear every marked fortress along the bay while saving flares [X] for lock-on warnings, then down Kaze-Zero.',
    briefing: 'Expect layered island radar networks and fast interceptors. Use flares liberally on approach.',
    victoryReport:
      'Dragon Gate has fallen. Captured naval charts reveal a fortified Pacific ring shielding the Directorate’s last retreat route.',
  },
  oceania: {
    callsign: 'RIFT-4',
    title: 'Reef Phantom',
    squad: 'Coral Bastion Patrol',
    chapterLabel: 'Act 6 of 7',
    operationName: 'Operation Reef Hammer',
    storyHook:
      'Out across open ocean atolls, Rift-4’s stealth patrol holds the final stepping stone to the polar fortress. Hop from captured runway to runway to stay fueled as you hunt down the Reef Phantom.',
    intelObjective: 'Refuel at captured blue bases between long island hops, follow the amber beam, and stop Rift-4.',
    briefing: 'Long ocean crossings separate each fortified atoll. Refuel at captured strips before pushing deep.',
    victoryReport:
      'The Pacific cordon is broken. Nothing stands between Skyline Wing and the Directorate’s Glacier Citadel in Antarctica.',
  },
  antarctica: {
    callsign: 'FROST-OMEGA',
    title: 'Polar Warden',
    squad: 'Glacier Zero Directorate',
    chapterLabel: 'Act 7 of 7 · Finale',
    operationName: 'Operation Whiteout',
    storyHook:
      'In the blinding polar storm sits the Glacier Citadel—the heart of the Iron Horizon Directorate. Dismantle all 15 outer ice bases and defeat Supreme Ace Frost-Omega to end the global war for good.',
    intelObjective: 'Stay locked onto the waypoint arrow through low visibility, clear all 15 polar bases, and defeat Frost-Omega.',
    briefing: 'The final theater. Low visibility and relentless boss sorties guard the ice-shelf fortress.',
    victoryReport:
      'Frost-Omega is down and the Glacier Citadel has surrendered. All seven continents fly under peaceful skies—Skyline Wing prevails.',
  },
};

export function getBossAceProfile(continentId: string): BossAceProfile {
  return CONTINENT_BOSS_ACES[continentId as ContinentId] || CONTINENT_BOSS_ACES.north_america;
}

export const ENDLESS_BOSS_ACES: Record<ContinentId, BossAceProfile> = {
  north_america: {
    callsign: 'APEX-9',
    title: 'Horizon Reaper',
    squad: 'Obsidian Wave Wing',
    chapterLabel: 'Endless Defense',
    operationName: 'Skyline Perimeter',
    storyHook: 'Hold the North American airport perimeter against escalating waves.',
    intelObjective: 'Eliminate every incoming wave and intercept Apex-9 every 5th wave.',
    briefing: 'Apex-9 leads the Endless Wave air assaults over North America every 5th wave.',
    victoryReport: 'Perimeter held against Apex-9.',
  },
  south_america: {
    callsign: 'STORM-4',
    title: 'Tempest Talon',
    squad: 'Jaguar Intercept Wing',
    chapterLabel: 'Endless Defense',
    operationName: 'Canopy Hold',
    storyHook: 'Defend southern airfields through dense storm waves.',
    intelObjective: 'Clear incoming wave forces and defeat Storm-4.',
    briefing: 'Storm-4 dominates high-altitude Endless sorties across South America.',
    victoryReport: 'Southern airspace secured.',
  },
  europe: {
    callsign: 'KRAKEN-2',
    title: 'Baltic Phantom',
    squad: 'Iron Valkyrie Wing',
    chapterLabel: 'Endless Defense',
    operationName: 'Fjord Watch',
    storyHook: 'Protect Europe’s runways from mixed air and armor waves.',
    intelObjective: 'Hold every airport base and stop Kraken-2.',
    briefing: 'Kraken-2 commands heavy mixed Endless waves across Europe.',
    victoryReport: 'European runways defended.',
  },
  africa: {
    callsign: 'SIROCCO-7',
    title: 'Dune Fang',
    squad: 'Red Mirage Squadron',
    chapterLabel: 'Endless Defense',
    operationName: 'Desert Shield',
    storyHook: 'Withstand relentless desert air raids across coastal strips.',
    intelObjective: 'Clear each wave and neutralize Sirocco-7.',
    briefing: 'Sirocco-7 sweeps desert and coastal airport bases during Endless waves.',
    victoryReport: 'Desert corridor held.',
  },
  asia: {
    callsign: 'RONIN-X',
    title: 'Crimson Tempest',
    squad: 'Night Lotus Wing',
    chapterLabel: 'Endless Defense',
    operationName: 'Bay Bastion',
    storyHook: 'Intercept high-speed eastern sorties over the harbor network.',
    intelObjective: 'Repel the wave assault and defeat Ronin-X.',
    briefing: 'Ronin-X leads relentless high-speed Endless air raids across Asia.',
    victoryReport: 'Eastern harbor perimeter secured.',
  },
  oceania: {
    callsign: 'CYCLONE-5',
    title: 'Reef Raider',
    squad: 'Southern Gale Wing',
    chapterLabel: 'Endless Defense',
    operationName: 'Atoll Guard',
    storyHook: 'Guard isolated island runways against open-ocean waves.',
    intelObjective: 'Keep the strips clear and shoot down Cyclone-5.',
    briefing: 'Cyclone-5 strikes across open ocean airport bases in Oceania.',
    victoryReport: 'Island perimeter secured.',
  },
  antarctica: {
    callsign: 'ZERO-OMEGA',
    title: 'Polar Sovereign',
    squad: 'Whiteout Directorate',
    chapterLabel: 'Endless Defense',
    operationName: 'Polar Last Stand',
    storyHook: 'Face the hardest Directorate wave formations on Earth.',
    intelObjective: 'Survive each wave and bring down Zero-Omega.',
    briefing: 'Zero-Omega commands the hardest Endless wave assaults on Earth.',
    victoryReport: 'Polar last stand victorious.',
  },
};

export function getEndlessBossAceProfile(continentId: string): BossAceProfile {
  return ENDLESS_BOSS_ACES[continentId as ContinentId] || ENDLESS_BOSS_ACES.north_america;
}

const ENDLESS_CONTINENT_ORDER: readonly ContinentId[] = [
  'north_america',
  'south_america',
  'europe',
  'africa',
  'asia',
  'oceania',
  'antarctica',
];

/**
 * Escalating Endless milestone wave per continent:
 * C1 (NA) = 30, C2 (SA) = 40, C3 (EU) = 50, C4 (AF) = 60,
 * C5 (AS) = 70, C6 (OC) = 80, C7 (AN) = 90.
 * Looping past Antarctica adds +70 waves per full cycle.
 */
export function getEndlessTargetWave(continentId: string, difficultyTier = 1): number {
  const idx = Math.max(0, ENDLESS_CONTINENT_ORDER.indexOf(continentId as ContinentId));
  const cycleBonus = Math.floor(Math.max(0, difficultyTier - 1) / ENDLESS_CONTINENT_ORDER.length) * 70;
  return 30 + idx * 10 + cycleBonus;
}

