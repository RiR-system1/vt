import { CharacterId, MatchSummary, PlayerProfile, PlayerSettings } from '../types/game';
import { CHARACTERS } from '../data/characters';

const PROFILE_KEY = 'rir_game_profile_v1';
const SETTINGS_KEY = 'rir_game_settings_v1';

const DEFAULT_PROFILE: PlayerProfile = {
  username: 'Survivor_BD',
  level: 1,
  xp: 0,
  coins: 750,
  rankPoints: 650,
  unlockedCharacters: ['medic', 'tank'],
  selectedCharacter: 'medic',
  stats: {
    matches: 0,
    wins: 0,
    kills: 0,
    headshots: 0,
    damage: 0,
  },
};

const DEFAULT_SETTINGS: PlayerSettings = {
  language: 'bn',
  sensitivity: 1.0,
  soundMuted: false,
  touchControls: 'auto',
  autoPickup: true,
  botCount: 20,
  botDifficulty: 'medium',
};

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      stats: { ...DEFAULT_PROFILE.stats, ...(parsed.stats ?? {}) },
      unlockedCharacters:
        Array.isArray(parsed.unlockedCharacters) && parsed.unlockedCharacters.length > 0
          ? parsed.unlockedCharacters
          : DEFAULT_PROFILE.unlockedCharacters,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSettings(): PlayerSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<PlayerSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: PlayerSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function unlockCharacterInProfile(
  profile: PlayerProfile,
  charId: CharacterId
): { profile: PlayerProfile; unlocked: boolean } {
  if (profile.unlockedCharacters.includes(charId)) {
    return {
      profile: { ...profile, selectedCharacter: charId },
      unlocked: true,
    };
  }
  const spec = CHARACTERS[charId];
  if (!spec || profile.coins < spec.unlockCost) {
    return { profile, unlocked: false };
  }
  const updated: PlayerProfile = {
    ...profile,
    coins: profile.coins - spec.unlockCost,
    unlockedCharacters: [...profile.unlockedCharacters, charId],
    selectedCharacter: charId,
  };
  saveProfile(updated);
  return { profile: updated, unlocked: true };
}

export function applyMatchResultToProfile(
  profile: PlayerProfile,
  summary: MatchSummary
): PlayerProfile {
  const newXp = profile.xp + summary.xpEarned;
  const newLevel = 1 + Math.floor(newXp / 250);
  const updated: PlayerProfile = {
    ...profile,
    xp: newXp,
    level: newLevel,
    coins: profile.coins + summary.coinsEarned,
    rankPoints: Math.max(0, profile.rankPoints + summary.rankPointsDelta),
    stats: {
      matches: profile.stats.matches + 1,
      wins: profile.stats.wins + (summary.victory ? 1 : 0),
      kills: profile.stats.kills + summary.kills,
      headshots: profile.stats.headshots + summary.headshots,
      damage: profile.stats.damage + Math.round(summary.damageDealt),
    },
  };
  saveProfile(updated);
  return updated;
}
