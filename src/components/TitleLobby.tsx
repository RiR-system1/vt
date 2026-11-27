import React, { useState } from 'react';
import {
  Crosshair,
  Globe,
  Play,
  Settings as SettingsIcon,
  Shield,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CharacterId, PlayerProfile, PlayerSettings } from '../types/game';
import { CHARACTER_LIST } from '../data/characters';
import { WEAPONS } from '../data/weapons';
import { getRankTier, UI_TEXT } from '../data/i18n';

interface TitleLobbyProps {
  profile: PlayerProfile;
  settings: PlayerSettings;
  onStartMatch: () => void;
  onSelectCharacter: (id: CharacterId) => void;
  onUnlockCharacter: (id: CharacterId) => void;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
}

type ModalTab = null | 'characters' | 'armory' | 'settings';

export const TitleLobby: React.FC<TitleLobbyProps> = ({
  profile,
  settings,
  onStartMatch,
  onSelectCharacter,
  onUnlockCharacter,
  onUpdateSettings,
}) => {
  const [activeModal, setActiveModal] = useState<ModalTab>(null);
  const t = UI_TEXT[settings.language];
  const isBn = settings.language === 'bn';
  const rank = getRankTier(profile.rankPoints);
  const selectedChar = CHARACTER_LIST.find((c) => c.id === profile.selectedCharacter) ?? CHARACTER_LIST[0];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Top Row: Minimal Player Identity & Language / Audio Quick Actions */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto bg-slate-950/80 border border-white/15 rounded-lg px-4 py-2.5 flex items-center gap-4 text-xs sm:text-sm">
          <div>
            <div className="font-display font-bold text-white tracking-wide">{profile.username}</div>
            <div className="text-slate-300 font-mono-num flex items-center gap-2 text-xs">
              <span>Lv.{profile.level}</span>
              <span aria-hidden="true">·</span>
              <span style={{ color: rank.color }}>{rank.name} ({profile.rankPoints})</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-400 font-semibold">{profile.coins} {t.coins}</span>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => onUpdateSettings({ language: isBn ? 'en' : 'bn' })}
            className="px-3 py-2 rounded-lg bg-slate-950/80 border border-white/15 text-xs font-semibold text-slate-100 hover:bg-slate-900 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-4 h-4 text-sky-400" />
            <span>{isBn ? 'EN' : 'বাংলা'}</span>
          </button>
          <button
            onClick={() => onUpdateSettings({ soundMuted: !settings.soundMuted })}
            aria-label="Toggle Sound"
            className="p-2 rounded-lg bg-slate-950/80 border border-white/15 text-slate-100 hover:bg-slate-900 cursor-pointer"
          >
            {settings.soundMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
        </div>
      </div>

      {/* Left-side Title Lockup over open negative space */}
      <div className="my-auto max-w-md pointer-events-none">
        <svg viewBox="0 0 360 88" className="w-64 sm:w-80 h-auto drop-shadow-[0_6px_20px_rgba(0,0,0,0.85)]" aria-label="RiR Game">
          <defs>
            <linearGradient id="rirFire" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#f97316" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          <polygon points="8,14 34,14 22,74 0,74" fill="url(#rirFire)" />
          <text
            x="42"
            y="58"
            fill="#ffffff"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="48"
            letterSpacing="3"
          >
            RiR GAME
          </text>
          <text
            x="44"
            y="80"
            fill="#facc15"
            fontFamily="Chakra Petch, Hind Siliguri, sans-serif"
            fontWeight="600"
            fontSize="16"
            letterSpacing="5"
          >
            {t.subtitle} · {profile.stats.wins} BOOYAH
          </text>
        </svg>

        <div className="mt-3 bg-slate-950/75 border border-white/15 rounded-lg px-3.5 py-2.5 max-w-xs">
          <div className="text-xs text-amber-400 font-semibold">
            {isBn ? selectedChar.nameBn : selectedChar.name} — {selectedChar.skillName}
          </div>
          <div className="text-xs text-slate-200 mt-0.5">
            {isBn ? selectedChar.activeBn : selectedChar.activeEn}
          </div>
        </div>
      </div>

      {/* Unified Bottom Action Dock */}
      <div className="flex flex-col items-center gap-2.5">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 bg-slate-950/88 border border-white/15 rounded-xl p-2 shadow-2xl">
          <button
            onClick={() => setActiveModal(activeModal === 'characters' ? null : 'characters')}
            className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
              activeModal === 'characters' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>{t.characters}</span>
          </button>

          <button
            onClick={() => setActiveModal(activeModal === 'armory' ? null : 'armory')}
            className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
              activeModal === 'armory' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Crosshair className="w-4 h-4" />
            <span>{t.armory}</span>
          </button>

          <button
            onClick={() => setActiveModal(activeModal === 'settings' ? null : 'settings')}
            className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
              activeModal === 'settings' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-100 hover:bg-slate-800'
            }`}
          >
            <SettingsIcon className="w-4 h-4" />
            <span>{t.settings}</span>
          </button>

          <button
            onClick={onStartMatch}
            className="px-7 py-2.5 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-slate-950 font-display font-bold text-sm sm:text-base tracking-wider flex items-center gap-2 shadow-lg whitespace-nowrap cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>{t.startMatch}</span>
          </button>
        </div>

        <div className="text-[11px] sm:text-xs text-slate-300 bg-slate-950/75 px-3 py-1 rounded text-center">
          {t.controlsHint}
        </div>
      </div>

      {/* Sub-Panels (Characters / Armory / Settings) */}
      {activeModal && (
        <div className="pointer-events-auto fixed inset-0 z-30 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[82vh] bg-slate-900 border border-white/15 rounded-xl flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <h2 className="font-display font-bold text-lg text-white">
                {activeModal === 'characters' ? t.characters : activeModal === 'armory' ? t.armory : t.settings}
              </h2>
              <button
                onClick={() => setActiveModal(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto">
              {activeModal === 'characters' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CHARACTER_LIST.map((ch) => {
                    const owned = profile.unlockedCharacters.includes(ch.id);
                    const isSelected = profile.selectedCharacter === ch.id;
                    const canBuy = profile.coins >= ch.unlockCost;
                    return (
                      <div
                        key={ch.id}
                        className={`p-3.5 rounded-lg border flex flex-col justify-between gap-3 ${
                          isSelected ? 'bg-slate-800 border-amber-500' : 'bg-slate-950/60 border-white/10'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-3.5 h-3.5 rounded-sm inline-block shrink-0"
                                style={{ backgroundColor: ch.primaryColor }}
                              />
                              <span className="font-display font-bold text-white">
                                {isBn ? ch.nameBn : ch.name}
                              </span>
                            </div>
                            <span className="text-xs text-amber-400 font-semibold">{ch.skillName}</span>
                          </div>
                          <div className="text-xs text-slate-400 mt-1">{isBn ? ch.roleBn : ch.roleEn}</div>
                          <div className="text-xs text-emerald-400 mt-2">
                            + {isBn ? ch.passiveBn : ch.passiveEn}
                          </div>
                          <div className="text-xs text-slate-200 mt-1">
                            {isBn ? ch.activeBn : ch.activeEn} ({ch.cooldown}s)
                          </div>
                        </div>

                        {owned ? (
                          <button
                            onClick={() => onSelectCharacter(ch.id)}
                            className={`w-full py-2 rounded-lg text-xs font-bold cursor-pointer ${
                              isSelected
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-800 hover:bg-slate-700 text-white'
                            }`}
                          >
                            {isSelected ? t.selected : t.select}
                          </button>
                        ) : (
                          <button
                            disabled={!canBuy}
                            onClick={() => onUnlockCharacter(ch.id)}
                            className={`w-full py-2 rounded-lg text-xs font-bold ${
                              canBuy
                                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {t.unlock} · {ch.unlockCost} {t.coins}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {activeModal === 'armory' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.values(WEAPONS).map((w) => (
                    <div key={w.id} className="p-3.5 rounded-lg bg-slate-950/60 border border-white/10">
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-white">{w.name}</span>
                        <span className="text-xs text-slate-400">{w.category} · {w.ammoType}</span>
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-xs font-mono-num text-slate-300">
                        <div>DMG: <span className="text-white font-semibold">{w.bodyDamage}{w.pellets > 1 ? `x${w.pellets}` : ''}</span></div>
                        <div>RPM: <span className="text-white font-semibold">{w.rpm}</span></div>
                        <div>MAG: <span className="text-white font-semibold">{w.magSize || '-'}</span></div>
                        <div>RNG: <span className="text-white font-semibold">{w.range}m</span></div>
                        <div>HS: <span className="text-amber-400 font-semibold">x{w.headshotMult}</span></div>
                        <div>RLD: <span className="text-white font-semibold">{w.reloadTime}s</span></div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeModal === 'settings' && (
                <div className="space-y-4 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-200">{t.languageLabel}</span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => onUpdateSettings({ language: 'bn' })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          settings.language === 'bn' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        বাংলা
                      </button>
                      <button
                        onClick={() => onUpdateSettings({ language: 'en' })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          settings.language === 'en' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        English
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-200">{t.botCountLabel}: <strong className="font-mono-num text-amber-400">{settings.botCount}</strong></span>
                    <input
                      type="range"
                      min={10}
                      max={30}
                      step={2}
                      value={settings.botCount}
                      onChange={(e) => onUpdateSettings({ botCount: Number(e.target.value) })}
                      className="w-44 accent-amber-500"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-200">{t.difficultyLabel}</span>
                    <div className="flex gap-2">
                      {(['easy', 'medium', 'hard'] as const).map((d) => (
                        <button
                          key={d}
                          onClick={() => onUpdateSettings({ botDifficulty: d })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                            settings.botDifficulty === d ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-200">{t.sensitivityLabel}: <strong className="font-mono-num text-amber-400">{settings.sensitivity.toFixed(1)}</strong></span>
                    <input
                      type="range"
                      min={0.4}
                      max={2.2}
                      step={0.1}
                      value={settings.sensitivity}
                      onChange={(e) => onUpdateSettings({ sensitivity: Number(e.target.value) })}
                      className="w-44 accent-amber-500"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-200">{t.touchLabel}</span>
                    <div className="flex gap-2">
                      {(['auto', 'always', 'off'] as const).map((mode) => (
                        <button
                          key={mode}
                          onClick={() => onUpdateSettings({ touchControls: mode })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                            settings.touchControls === mode ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-200">{t.autoPickupLabel}</span>
                    <button
                      onClick={() => onUpdateSettings({ autoPickup: !settings.autoPickup })}
                      className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        settings.autoPickup ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {settings.autoPickup ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="pt-3 border-t border-white/10 text-xs text-slate-400 flex items-center gap-2">
                    <Shield className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>
                      {isBn
                        ? 'সব স্কিল, অস্ত্র এবং কয়েন গেম খেলেই আনলক হয় — কোনো পে-টু-উইন সুবিধা নেই।'
                        : 'All characters and weapons are balanced and unlocked strictly with earned coins.'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
