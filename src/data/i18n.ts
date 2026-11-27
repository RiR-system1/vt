import { Language } from '../types/game';

export const UI_TEXT: Record<
  Language,
  {
    title: string;
    subtitle: string;
    startMatch: string;
    characters: string;
    armory: string;
    settings: string;
    alive: string;
    kills: string;
    damage: string;
    zoneShrinking: string;
    nextZoneIn: string;
    outsideZone: string;
    jumpPlane: string;
    diving: string;
    parachuteOpen: string;
    booyah: string;
    eliminated: string;
    playAgain: string;
    backToLobby: string;
    pause: string;
    resume: string;
    quitMatch: string;
    coins: string;
    rank: string;
    unlock: string;
    selected: string;
    select: string;
    reloading: string;
    healing: string;
    glooWall: string;
    skill: string;
    controlsHint: string;
    botCountLabel: string;
    difficultyLabel: string;
    touchLabel: string;
    autoPickupLabel: string;
    sensitivityLabel: string;
    languageLabel: string;
    rankLabel: string;
    placementLabel: string;
    surviveLabel: string;
    headshotsLabel: string;
    earnedLabel: string;
    airdropIncoming: string;
  }
> = {
  bn: {
    title: 'RiR GAME',
    subtitle: 'ব্যাটল রয়্যাল',
    startMatch: 'ম্যাচ শুরু করো',
    characters: 'ক্যারেক্টার',
    armory: 'অস্ত্র ভান্ডার',
    settings: 'সেটিংস',
    alive: 'জীবিত',
    kills: 'কিল',
    damage: 'ড্যামেজ',
    zoneShrinking: 'সেফ জোন ছোট হচ্ছে',
    nextZoneIn: 'পরবর্তী জোন',
    outsideZone: 'সতর্কতা: সেফ জোনের বাইরে!',
    jumpPlane: 'প্লেন থেকে লাফ দাও [Space]',
    diving: 'ডাইভ দাও [W] · প্যারাশুট অটো খুলবে',
    parachuteOpen: 'প্যারাশুট খোলা · দিক ঠিক করো',
    booyah: 'BOOYAH!',
    eliminated: 'ম্যাচ শেষ',
    playAgain: 'আবার খেলো',
    backToLobby: 'লবিতে ফিরে যাও',
    pause: 'বিরতি',
    resume: 'খেলা চালিয়ে যাও',
    quitMatch: 'লবিতে যাও',
    coins: 'কয়েন',
    rank: 'র‍্যাংক',
    unlock: 'আনলক',
    selected: 'নির্বাচিত',
    select: 'বাছাই করো',
    reloading: 'রিলোড হচ্ছে...',
    healing: 'হিল হচ্ছে...',
    glooWall: 'গ্লু ওয়াল',
    skill: 'স্কিল',
    controlsHint: 'WASD চলা · মাউস এইম/গুলি · RMB স্কোপ · G গ্লু ওয়াল · Q গ্রেনেড · E স্কিল · F লুট/গাড়ি · H হিল',
    botCountLabel: 'মোট প্লেয়ার (বট সহ)',
    difficultyLabel: 'বটের দক্ষতা',
    touchLabel: 'মোবাইল টাচ কন্ট্রোল',
    autoPickupLabel: 'অটো-পিকআপ লুট',
    sensitivityLabel: 'মাউস/টাচ সেন্সিটিভিটি',
    languageLabel: 'ভাষা (Language)',
    rankLabel: 'র‍্যাংক পয়েন্ট',
    placementLabel: 'অবস্থান',
    surviveLabel: 'বেঁচে থাকা',
    headshotsLabel: 'হেডশট',
    earnedLabel: 'অর্জিত পুরস্কার',
    airdropIncoming: 'এয়ারড্রপ আসছে! ম্যাপে লাল মার্কার দেখো',
  },
  en: {
    title: 'RiR GAME',
    subtitle: 'BATTLE ROYALE',
    startMatch: 'START MATCH',
    characters: 'CHARACTERS',
    armory: 'ARMORY',
    settings: 'SETTINGS',
    alive: 'ALIVE',
    kills: 'KILLS',
    damage: 'DAMAGE',
    zoneShrinking: 'SAFE ZONE SHRINKING',
    nextZoneIn: 'NEXT ZONE',
    outsideZone: 'WARNING: OUTSIDE SAFE ZONE!',
    jumpPlane: 'JUMP FROM PLANE [Space]',
    diving: 'FREEFALL · AUTO CHUTE AT 22M',
    parachuteOpen: 'PARACHUTE OPEN · STEER TO LAND',
    booyah: 'BOOYAH!',
    eliminated: 'ELIMINATED',
    playAgain: 'PLAY AGAIN',
    backToLobby: 'BACK TO LOBBY',
    pause: 'PAUSED',
    resume: 'RESUME',
    quitMatch: 'EXIT TO LOBBY',
    coins: 'COINS',
    rank: 'RANK',
    unlock: 'UNLOCK',
    selected: 'EQUIPPED',
    select: 'EQUIP',
    reloading: 'RELOADING...',
    healing: 'USING ITEM...',
    glooWall: 'GLOO WALL',
    skill: 'SKILL',
    controlsHint: 'WASD Move · LMB Fire · RMB Scope · G Gloo Wall · Q Grenade · E Skill · F Loot/Drive · H Heal',
    botCountLabel: 'Match Size (with Bots)',
    difficultyLabel: 'Bot AI Difficulty',
    touchLabel: 'Mobile Touch Controls',
    autoPickupLabel: 'Auto-Pickup Loot',
    sensitivityLabel: 'Aim Sensitivity',
    languageLabel: 'Language',
    rankLabel: 'Rank Points',
    placementLabel: 'Placement',
    surviveLabel: 'Survived',
    headshotsLabel: 'Headshots',
    earnedLabel: 'Match Rewards',
    airdropIncoming: 'AIRDROP INCOMING! CHECK RED MARKER',
  },
};

export function getRankTier(points: number): { name: string; color: string } {
  if (points >= 3200) return { name: 'Grandmaster', color: '#ef4444' };
  if (points >= 2600) return { name: 'Heroic', color: '#f97316' };
  if (points >= 2000) return { name: 'Diamond', color: '#38bdf8' };
  if (points >= 1500) return { name: 'Platinum', color: '#2dd4bf' };
  if (points >= 1000) return { name: 'Gold', color: '#facc15' };
  if (points >= 500) return { name: 'Silver', color: '#cbd5e1' };
  return { name: 'Bronze', color: '#d97706' };
}
