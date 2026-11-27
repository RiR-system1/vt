import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Flame,
  Heart,
  Pause,
  RotateCw,
  Shield,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  DamageNumberItem,
  HudSnapshot,
  KillFeedItem,
  PlayerProfile,
  PlayerSettings,
} from '../types/game';
import { WEAPONS } from '../data/weapons';
import { CONSUMABLES } from '../data/items';
import { CHARACTERS } from '../data/characters';
import { UI_TEXT } from '../data/i18n';
import { GameEngine } from '../engine/GameEngine';
import { Minimap } from './Minimap';

interface GameHUDProps {
  hud: HudSnapshot;
  profile: PlayerProfile;
  settings: PlayerSettings;
  killFeed: KillFeedItem[];
  damageNumbers: DamageNumberItem[];
  hitMarker: { headshot: boolean; key: number } | null;
  engine: GameEngine | null;
  onToggleMute: () => void;
  onExitToLobby: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  profile,
  settings,
  killFeed,
  damageNumbers,
  hitMarker,
  engine,
  onToggleMute,
  onExitToLobby,
}) => {
  const t = UI_TEXT[settings.language];
  const isBn = settings.language === 'bn';
  const charSpec = CHARACTERS[profile.selectedCharacter];

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  useEffect(() => {
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    setIsTouchDevice(
      settings.touchControls === 'always' || (settings.touchControls === 'auto' && hasTouch)
    );
  }, [settings.touchControls]);

  // Virtual Joystick tracking
  const joyRef = useRef<HTMLDivElement | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const lookTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);

  const handleJoyMove = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el || !engine) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    engine.setTouchMove(dx / maxR, dy / maxR);
  };

  const resetJoy = () => {
    setJoyKnob({ x: 0, y: 0 });
    engine?.setTouchMove(0, 0);
  };

  // Compass heading calculation
  const headingDeg = (((-hud.playerYaw * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cardinal = dirs[Math.round(headingDeg / 45) % 8];

  const activeSlotState = hud.slots[hud.activeSlot];
  const activeWeapon = activeSlotState ? WEAPONS[activeSlotState.weaponId] : null;
  const throwCount = hud.inventory[hud.selectedThrowable];
  const healTotalCount =
    hud.inventory.medkit +
    hud.inventory.first_aid +
    hud.inventory.bandage +
    hud.inventory.energy_drink;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Outside Safe Zone Red Vignette */}
      {hud.outsideZone && (
        <div
          className="fixed inset-0 pointer-events-none border-[10px] border-red-600/55"
          style={{ boxShadow: 'inset 0 0 90px rgba(220,38,38,0.45)' }}
        />
      )}

      {/* Flashbang Whiteout */}
      {hud.flashAlpha > 0.02 && (
        <div
          className="fixed inset-0 bg-white pointer-events-none"
          style={{ opacity: hud.flashAlpha }}
        />
      )}

      {/* Scope Overlay (when ADS zoomed >= 2x) */}
      {hud.isScoped && hud.scopeZoom >= 2 && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div className="w-[340px] h-[340px] sm:w-[440px] sm:h-[440px] rounded-full border-4 border-slate-950 shadow-[0_0_0_200vmax_rgba(2,6,23,0.88)] relative flex items-center justify-center">
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-red-500/75" />
            <div className="absolute inset-y-0 left-1/2 w-[1px] bg-red-500/75" />
            <div className="w-2 h-2 rounded-full bg-red-500" />
            <div className="absolute bottom-5 text-xs font-mono-num text-amber-400 font-bold">
              {hud.scopeZoom}x SCOPE
            </div>
          </div>
        </div>
      )}

      {/* Touch Look Surface (Right half of screen in touch mode) */}
      {isTouchDevice && hud.phase !== 'PAUSED' && (
        <div
          className="fixed right-0 top-0 bottom-0 w-1/2 pointer-events-auto"
          onTouchStart={(e) => {
            const touch = e.changedTouches[0];
            if (touch && !lookTouchRef.current) {
              lookTouchRef.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
            }
          }}
          onTouchMove={(e) => {
            if (!lookTouchRef.current || !engine) return;
            for (let i = 0; i < e.changedTouches.length; i++) {
              const tc = e.changedTouches[i];
              if (tc.identifier === lookTouchRef.current.id) {
                engine.addTouchLook(tc.clientX - lookTouchRef.current.x, tc.clientY - lookTouchRef.current.y);
                lookTouchRef.current.x = tc.clientX;
                lookTouchRef.current.y = tc.clientY;
              }
            }
          }}
          onTouchEnd={(e) => {
            const active = lookTouchRef.current;
            if (!active) return;
            for (let i = 0; i < e.changedTouches.length; i++) {
              if (e.changedTouches[i].identifier === active.id) {
                lookTouchRef.current = null;
                break;
              }
            }
          }}
        />
      )}

      {/* TOP ROW */}
      <div className="flex items-start justify-between p-3 sm:p-4 gap-3">
        {/* Top-Left: Minimap */}
        <div className="pointer-events-auto">
          <Minimap hud={hud} lang={settings.language} />
        </div>

        {/* Top-Center: Compass + Alive & Kills */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="bg-slate-950/80 border border-white/15 rounded-lg px-3.5 py-1 flex items-center gap-3 text-xs font-mono-num text-slate-200">
            <span className="text-amber-400 font-bold">{cardinal} {Math.round(headingDeg)}°</span>
            <span aria-hidden="true">·</span>
            <span>{t.alive}: <strong className="text-white text-sm">{hud.aliveCount}</strong>/{hud.totalPlayers}</span>
            <span aria-hidden="true">·</span>
            <span>{t.kills}: <strong className="text-emerald-400 text-sm">{hud.kills}</strong></span>
          </div>

          {hud.outsideZone && (
            <div className="bg-red-600/90 text-white text-xs font-bold px-3 py-1 rounded">
              {t.outsideZone} (-{hud.outsideZoneDamage}/s)
            </div>
          )}

          {hud.airdropAlert && (
            <div className="bg-amber-500/95 text-slate-950 text-xs font-bold px-3 py-1 rounded">
              {hud.airdropAlert}
            </div>
          )}
        </div>

        {/* Top-Right: Controls + Kill Feed */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              onClick={onToggleMute}
              className="p-2 rounded-lg bg-slate-950/80 border border-white/15 text-slate-100 hover:bg-slate-900 cursor-pointer"
              aria-label="Toggle Mute"
            >
              {settings.soundMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
            <button
              onClick={() => engine?.setPaused(true)}
              className="p-2 rounded-lg bg-slate-950/80 border border-white/15 text-slate-100 hover:bg-slate-900 cursor-pointer"
              aria-label="Pause"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col items-end gap-1 max-w-[230px]">
            {killFeed.map((kf) => (
              <div
                key={kf.id}
                className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 ${
                  kf.isPlayerKiller
                    ? 'bg-emerald-950/85 border border-emerald-500/40 text-emerald-200'
                    : 'bg-slate-950/75 border border-white/10 text-slate-200'
                }`}
              >
                <span className="truncate max-w-[82px] font-semibold">{kf.killer}</span>
                <span className={kf.headshot ? 'text-red-400 font-bold' : 'text-amber-400'}>
                  {kf.headshot ? '⊕' : '→'} {kf.weapon}
                </span>
                <span className="truncate max-w-[82px]">{kf.victim}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CENTER: Crosshair, Hit Marker, Damage Numbers, Prompts */}
      {hud.phase === 'PLAYING' && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          {/* Dynamic Crosshair */}
          {(!hud.isScoped || hud.scopeZoom < 2) && !hud.inVehicle && (
            <div
              className="relative flex items-center justify-center"
              style={{
                width: `${18 + hud.crosshairSpread * 4}px`,
                height: `${18 + hud.crosshairSpread * 4}px`,
              }}
            >
              <span
                className={`absolute top-0 w-[2px] h-2 ${
                  hud.aimingAtEnemy ? 'bg-red-500' : 'bg-white'
                }`}
              />
              <span
                className={`absolute bottom-0 w-[2px] h-2 ${
                  hud.aimingAtEnemy ? 'bg-red-500' : 'bg-white'
                }`}
              />
              <span
                className={`absolute left-0 h-[2px] w-2 ${
                  hud.aimingAtEnemy ? 'bg-red-500' : 'bg-white'
                }`}
              />
              <span
                className={`absolute right-0 h-[2px] w-2 ${
                  hud.aimingAtEnemy ? 'bg-red-500' : 'bg-white'
                }`}
              />
              <span
                className={`w-1 h-1 rounded-full ${
                  hud.aimingAtEnemy ? 'bg-red-500' : 'bg-white/80'
                }`}
              />
            </div>
          )}

          {/* Hit Marker X */}
          {hitMarker && (
            <div
              key={hitMarker.key}
              className={`absolute w-7 h-7 flex items-center justify-center ${
                hitMarker.headshot ? 'text-red-500 scale-125' : 'text-white'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-6 h-6 stroke-current" strokeWidth="2.6">
                <line x1="4" y1="4" x2="9" y2="9" />
                <line x1="20" y1="4" x2="15" y2="9" />
                <line x1="4" y1="20" x2="9" y2="15" />
                <line x1="20" y1="20" x2="15" y2="15" />
              </svg>
            </div>
          )}

          {/* Directional Damage Indicator */}
          {hud.damageDirectionAlpha > 0.05 && hud.damageDirectionAngle !== null && (
            <div
              className="absolute w-44 h-44 flex items-start justify-center"
              style={{
                transform: `rotate(${(hud.damageDirectionAngle * 180) / Math.PI}deg)`,
                opacity: hud.damageDirectionAlpha,
              }}
            >
              <div className="w-10 h-3 bg-red-500 rounded-full blur-[1px]" />
            </div>
          )}
        </div>
      )}

      {/* Floating Damage Numbers */}
      {damageNumbers.map((d) => (
        <div
          key={d.id}
          className={`fixed pointer-events-none font-mono-num font-bold animate-hit-pop ${
            d.headshot ? 'text-red-500 text-xl' : 'text-amber-300 text-base'
          }`}
          style={{ left: d.screenX, top: d.screenY, textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}
        >
          {d.amount}{d.headshot ? '!' : ''}
        </div>
      ))}

      {/* Plane / Parachute / Reload / Healing / Interact Center Prompts */}
      <div className="fixed inset-x-0 bottom-40 sm:bottom-36 flex flex-col items-center gap-2 pointer-events-none">
        {hud.phase === 'PLANE' && (
          <button
            onClick={() => engine?.jumpFromPlane()}
            className="pointer-events-auto px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base shadow-xl cursor-pointer"
          >
            {t.jumpPlane}
          </button>
        )}

        {hud.phase === 'PARACHUTE' && (
          <div className="bg-slate-950/80 border border-white/15 px-4 py-1.5 rounded-lg text-xs font-semibold text-sky-300 font-mono-num">
            {hud.altitude <= 24 ? t.parachuteOpen : t.diving} · {hud.altitude}m
          </div>
        )}

        {hud.isReloading && (
          <div className="bg-slate-950/85 border border-white/15 px-4 py-1.5 rounded-lg w-48">
            <div className="text-[11px] text-amber-300 font-semibold text-center mb-1">{t.reloading}</div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-amber-400" style={{ width: `${hud.reloadProgress * 100}%` }} />
            </div>
          </div>
        )}

        {hud.healingState && (
          <div className="bg-slate-950/85 border border-emerald-500/40 px-4 py-1.5 rounded-lg w-48">
            <div className="text-[11px] text-emerald-300 font-semibold text-center mb-1">
              {isBn ? CONSUMABLES[hud.healingState.itemId].nameBn : CONSUMABLES[hud.healingState.itemId].nameEn}
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-400" style={{ width: `${hud.healingState.progress * 100}%` }} />
            </div>
          </div>
        )}

        {hud.interactPrompt && (
          <button
            onClick={() => engine?.triggerInteract()}
            className="pointer-events-auto bg-slate-950/88 border border-amber-400/60 text-amber-300 px-4 py-1.5 rounded-lg text-xs font-bold shadow cursor-pointer"
          >
            {hud.interactPrompt}
          </button>
        )}
      </div>

      {/* BOTTOM BAR */}
      <div className="fixed inset-x-0 bottom-0 p-3 sm:p-4 flex items-end justify-between gap-3">
        {/* Bottom-Left: Touch Joystick + HP / Shield / Armor + Quick Heal */}
        <div className="flex flex-col gap-2">
          {isTouchDevice && (hud.phase === 'PLAYING' || hud.phase === 'PARACHUTE') && (
            <div
              ref={joyRef}
              onTouchStart={(e) => {
                const tc = e.changedTouches[0];
                if (tc) handleJoyMove(tc.clientX, tc.clientY);
              }}
              onTouchMove={(e) => {
                const tc = e.changedTouches[0];
                if (tc) handleJoyMove(tc.clientX, tc.clientY);
              }}
              onTouchEnd={resetJoy}
              onTouchCancel={resetJoy}
              className="pointer-events-auto w-28 h-28 rounded-full bg-slate-950/55 border-2 border-white/25 relative flex items-center justify-center mb-1"
            >
              <div
                className="w-11 h-11 rounded-full bg-white/80 shadow"
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>
          )}

          <div className="pointer-events-auto bg-slate-950/85 border border-white/15 rounded-lg p-2.5 w-60 sm:w-72">
            {/* Armor & Quick Heal Row */}
            <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-300 mb-1.5">
              <div className="flex items-center gap-2">
                <span className={hud.vestLevel > 0 ? 'text-sky-400 font-bold' : 'text-slate-500'}>
                  VEST Lv.{hud.vestLevel}
                </span>
                <span className={hud.helmetLevel > 0 ? 'text-sky-400 font-bold' : 'text-slate-500'}>
                  HELM Lv.{hud.helmetLevel}
                </span>
              </div>
              <button
                onClick={() => engine?.useQuickHeal()}
                className="px-2 py-0.5 rounded bg-emerald-600/85 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Heart className="w-3 h-3" />
                <span>[H] {healTotalCount}</span>
              </button>
            </div>

            {/* Shield Bar */}
            {hud.shield > 0 && (
              <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mb-1">
                <div className="h-full bg-sky-400" style={{ width: `${(hud.shield / hud.maxShield) * 100}%` }} />
              </div>
            )}

            {/* HP Bar */}
            <div className="flex items-center gap-2">
              <div className="flex-1 h-3 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.hp > 50 ? 'bg-emerald-500' : hud.hp > 25 ? 'bg-amber-500' : 'bg-red-500'
                  }`}
                  style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 100)}%` }}
                />
              </div>
              <span className="font-mono-num font-bold text-xs text-white w-12 text-right">
                {hud.hp}/{hud.maxHp}
              </span>
            </div>

            {hud.inVehicle && (
              <div className="mt-1.5 text-[11px] font-mono-num text-amber-400 flex justify-between">
                <span>{hud.inVehicle.toUpperCase()}</span>
                <span>HP {hud.vehicleHp}/{hud.vehicleMaxHp}</span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom-Right: Weapon Slots + Gloo Wall + Grenade + Character Skill + Mobile Action Buttons */}
        <div className="flex flex-col items-end gap-2">
          {/* Touch Action Buttons */}
          {isTouchDevice && hud.phase === 'PLAYING' && (
            <div className="pointer-events-auto grid grid-cols-3 gap-2 mb-1">
              <button
                onTouchStart={() => engine?.toggleScope()}
                onClick={() => engine?.toggleScope()}
                className={`w-12 h-12 rounded-full border flex items-center justify-center text-xs font-bold ${
                  hud.isScoped ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-slate-950/75 text-white border-white/25'
                }`}
              >
                <Crosshair className="w-5 h-5" />
              </button>
              <button
                onClick={() => engine?.triggerReload()}
                className="w-12 h-12 rounded-full bg-slate-950/75 border border-white/25 text-white flex items-center justify-center"
              >
                <RotateCw className="w-5 h-5" />
              </button>
              <button
                onClick={() => engine?.triggerJump()}
                className="w-12 h-12 rounded-full bg-slate-950/75 border border-white/25 text-white text-xs font-bold"
              >
                JUMP
              </button>
              <button
                onClick={() => engine?.toggleCrouch()}
                className={`w-12 h-12 rounded-full border text-xs font-bold ${
                  hud.stance === 'crouch' ? 'bg-sky-500 text-slate-950 border-sky-300' : 'bg-slate-950/75 text-white border-white/25'
                }`}
              >
                CRCH
              </button>
              <button
                onClick={() => engine?.toggleProne()}
                className={`w-12 h-12 rounded-full border text-xs font-bold ${
                  hud.stance === 'prone' ? 'bg-sky-500 text-slate-950 border-sky-300' : 'bg-slate-950/75 text-white border-white/25'
                }`}
              >
                PRNE
              </button>
              <button
                onTouchStart={() => engine?.setFiring(true)}
                onTouchEnd={() => engine?.setFiring(false)}
                onTouchCancel={() => engine?.setFiring(false)}
                className="w-16 h-16 -mt-2 rounded-full bg-red-600/90 border-2 border-amber-300 text-white font-display font-bold text-xs shadow-lg"
              >
                FIRE
              </button>
            </div>
          )}

          {/* Tactical Gadgets + Skill Row */}
          <div className="pointer-events-auto flex items-center gap-2">
            {/* Gloo Wall Button */}
            <button
              onClick={() => engine?.deployGlooWall()}
              className="px-3 py-2 rounded-lg bg-slate-950/85 border border-sky-400/50 text-sky-300 hover:bg-slate-900 flex items-center gap-1.5 text-xs font-bold cursor-pointer"
            >
              <Shield className="w-4 h-4" />
              <span>[G] {hud.inventory.gloo_wall}</span>
            </button>

            {/* Grenade Button */}
            <button
              onClick={() => engine?.throwGrenade()}
              onContextMenu={(e) => {
                e.preventDefault();
                engine?.cycleThrowable();
              }}
              className="px-3 py-2 rounded-lg bg-slate-950/85 border border-orange-400/50 text-orange-300 hover:bg-slate-900 flex items-center gap-1.5 text-xs font-bold cursor-pointer"
            >
              <Flame className="w-4 h-4" />
              <span>[Q] {throwCount}</span>
            </button>

            {/* Character Active Skill */}
            <button
              onClick={() => engine?.activateCharacterSkill()}
              className={`px-3.5 py-2 rounded-lg border flex items-center gap-1.5 text-xs font-bold cursor-pointer ${
                hud.skillActiveRemaining > 0
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : hud.skillCooldown > 0
                  ? 'bg-slate-950/85 text-slate-400 border-white/15'
                  : 'bg-slate-950/85 text-amber-400 border-amber-400/60 hover:bg-slate-900'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span className="font-mono-num">
                [E] {hud.skillCooldown > 0 ? `${Math.ceil(hud.skillCooldown)}s` : charSpec.skillName}
              </span>
            </button>
          </div>

          {/* 3 Weapon Slots */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            {([0, 1, 2] as const).map((idx) => {
              const slot = hud.slots[idx];
              const wep = slot ? WEAPONS[slot.weaponId] : null;
              const isActive = hud.activeSlot === idx;
              const reserve = wep && wep.ammoType !== 'None' ? hud.ammoReserve[wep.ammoType] : 0;
              return (
                <button
                  key={idx}
                  onClick={() => engine?.switchWeaponSlot(idx)}
                  className={`px-3 py-2 rounded-lg border text-left min-w-[92px] sm:min-w-[114px] cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 border-amber-400 text-white'
                      : 'bg-slate-950/80 border-white/15 text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <div className="text-[11px] font-display font-bold truncate">
                    {idx + 1}. {wep ? wep.name : '---'}
                  </div>
                  <div className="text-[11px] font-mono-num text-amber-400">
                    {slot && wep
                      ? wep.ammoType === 'None'
                        ? '∞'
                        : `${slot.ammoInMag} / ${reserve}`
                      : '-'}
                  </div>
                </button>
              );
            })}
          </div>

          {activeWeapon && !isTouchDevice && (
            <div className="text-[10px] text-slate-300 bg-slate-950/75 px-2 py-0.5 rounded">
              Click canvas to lock aim · RMB Scope · C Crouch · Z Prone · T Switch Grenade
            </div>
          )}
        </div>
      </div>

      {/* PAUSE MODAL */}
      {hud.phase === 'PAUSED' && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-white/15 rounded-xl p-6 w-full max-w-sm text-center space-y-4 shadow-2xl">
            <h2 className="font-display font-bold text-2xl text-white">{t.pause}</h2>
            <div className="space-y-2.5">
              <button
                onClick={() => engine?.setPaused(false)}
                className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
              >
                {t.resume}
              </button>
              <button
                onClick={onExitToLobby}
                className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
              >
                {t.quitMatch}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
