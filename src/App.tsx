/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CharacterId,
  DamageNumberItem,
  HudSnapshot,
  KillFeedItem,
  MatchSummary,
  PlayerProfile,
  PlayerSettings,
} from './types/game';
import {
  applyMatchResultToProfile,
  loadProfile,
  loadSettings,
  saveProfile,
  saveSettings,
  unlockCharacterInProfile,
} from './store/playerStore';
import { soundEngine } from './audio/soundEngine';
import { GameEngine } from './engine/GameEngine';
import { TitleLobby } from './components/TitleLobby';
import { GameHUD } from './components/GameHUD';
import { MatchEndModal } from './components/MatchEndModal';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [settings, setSettings] = useState<PlayerSettings>(() => {
    const s = loadSettings();
    soundEngine.setMuted(s.soundMuted);
    return s;
  });

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [killFeed, setKillFeed] = useState<KillFeedItem[]>([]);
  const [damageNumbers, setDamageNumbers] = useState<DamageNumberItem[]>([]);
  const [hitMarker, setHitMarker] = useState<{ headshot: boolean; key: number } | null>(null);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Mount Three.js engine once in isolated container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new GameEngine(container, profileRef.current, settingsRef.current, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onKillFeed: (item) => {
        setKillFeed((prev) => [item, ...prev].slice(0, 5));
      },
      onDamageNumber: (item) => {
        setDamageNumbers((prev) => [...prev.slice(-8), item]);
      },
      onHitMarker: (headshot) => {
        setHitMarker({ headshot, key: performance.now() });
      },
      onMatchEnd: (summary) => {
        setMatchSummary(summary);
        setProfile((prev) => applyMatchResultToProfile(prev, summary));
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync profile & settings changes to engine
  useEffect(() => {
    engineRef.current?.updateProfileAndSettings(profile, settings);
  }, [profile, settings]);

  // Clear expired kill feed / damage numbers / hit markers
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = performance.now();
      setKillFeed((prev) => prev.filter((k) => now - k.timestamp < 5500));
      setDamageNumbers((prev) => prev.filter((d) => now - d.timestamp < 850));
    }, 250);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!hitMarker) return;
    const t = window.setTimeout(() => setHitMarker(null), 160);
    return () => clearTimeout(t);
  }, [hitMarker]);

  const handleStartMatch = useCallback(() => {
    setMatchSummary(null);
    setKillFeed([]);
    setDamageNumbers([]);
    engineRef.current?.startNewMatch();
  }, []);

  const handleSelectCharacter = useCallback((charId: CharacterId) => {
    setProfile((prev) => {
      const next = { ...prev, selectedCharacter: charId };
      saveProfile(next);
      return next;
    });
  }, []);

  const handleUnlockCharacter = useCallback((charId: CharacterId) => {
    setProfile((prev) => unlockCharacterInProfile(prev, charId).profile);
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<PlayerSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleBackToLobby = useCallback(() => {
    setMatchSummary(null);
    engineRef.current?.returnToLobby();
  }, []);

  const phase = hud?.phase ?? 'LOBBY';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Title & Lobby UI */}
      {phase === 'LOBBY' && (
        <TitleLobby
          profile={profile}
          settings={settings}
          onStartMatch={handleStartMatch}
          onSelectCharacter={handleSelectCharacter}
          onUnlockCharacter={handleUnlockCharacter}
          onUpdateSettings={handleUpdateSettings}
        />
      )}

      {/* Active In-Match HUD */}
      {hud && phase !== 'LOBBY' && phase !== 'VICTORY' && phase !== 'GAME_OVER' && (
        <GameHUD
          hud={hud}
          profile={profile}
          settings={settings}
          killFeed={killFeed}
          damageNumbers={damageNumbers}
          hitMarker={hitMarker}
          engine={engineRef.current}
          onToggleMute={() => handleUpdateSettings({ soundMuted: !settings.soundMuted })}
          onExitToLobby={handleBackToLobby}
        />
      )}

      {/* BOOYAH / Game Over Summary */}
      {matchSummary && (phase === 'VICTORY' || phase === 'GAME_OVER') && (
        <MatchEndModal
          summary={matchSummary}
          lang={settings.language}
          onPlayAgain={handleStartMatch}
          onBackToLobby={handleBackToLobby}
        />
      )}
    </div>
  );
}
