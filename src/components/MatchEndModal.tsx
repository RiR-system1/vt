import React from 'react';
import { Award, RotateCcw, Home } from 'lucide-react';
import { Language, MatchSummary } from '../types/game';
import { UI_TEXT } from '../data/i18n';

interface MatchEndModalProps {
  summary: MatchSummary;
  lang: Language;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

export const MatchEndModal: React.FC<MatchEndModalProps> = ({
  summary,
  lang,
  onPlayAgain,
  onBackToLobby,
}) => {
  const t = UI_TEXT[lang];
  const mins = Math.floor(summary.surviveSeconds / 60);
  const secs = summary.surviveSeconds % 60;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-xl p-6 shadow-2xl">
        <div className="text-center">
          {summary.victory && (
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 mb-2">
              <Award className="w-7 h-7" />
            </div>
          )}
          <h1
            className={`font-display font-bold text-4xl tracking-wider ${
              summary.victory ? 'text-amber-400' : 'text-red-400'
            }`}
          >
            {summary.victory ? t.booyah : t.eliminated}
          </h1>
          {!summary.victory && summary.killedBy && (
            <p className="text-xs text-slate-400 mt-1">Eliminated by {summary.killedBy}</p>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 text-sm font-mono-num">
          <div className="bg-slate-950/70 border border-white/10 rounded-lg p-3">
            <div className="text-xs text-slate-400">{t.placementLabel}</div>
            <div className="text-xl font-bold text-white">#{summary.placement} / {summary.totalPlayers}</div>
          </div>
          <div className="bg-slate-950/70 border border-white/10 rounded-lg p-3">
            <div className="text-xs text-slate-400">{t.kills}</div>
            <div className="text-xl font-bold text-emerald-400">{summary.kills} ({summary.headshots} HS)</div>
          </div>
          <div className="bg-slate-950/70 border border-white/10 rounded-lg p-3">
            <div className="text-xs text-slate-400">{t.damage}</div>
            <div className="text-xl font-bold text-amber-300">{Math.round(summary.damageDealt)}</div>
          </div>
          <div className="bg-slate-950/70 border border-white/10 rounded-lg p-3">
            <div className="text-xs text-slate-400">{t.surviveLabel}</div>
            <div className="text-xl font-bold text-white">{mins}:{secs.toString().padStart(2, '0')}</div>
          </div>
        </div>

        <div className="mt-4 bg-slate-950/70 border border-white/10 rounded-lg p-3 flex items-center justify-between text-xs font-mono-num">
          <span className="text-slate-300">{t.earnedLabel}</span>
          <div className="flex items-center gap-3 font-bold">
            <span className="text-amber-400">+{summary.coinsEarned} {t.coins}</span>
            <span className="text-sky-400">+{summary.xpEarned} XP</span>
            <span className={summary.rankPointsDelta >= 0 ? 'text-emerald-400' : 'text-red-400'}>
              {summary.rankPointsDelta >= 0 ? `+${summary.rankPointsDelta}` : summary.rankPointsDelta} RP
            </span>
          </div>
        </div>

        <div className="mt-5 flex gap-3">
          <button
            onClick={onBackToLobby}
            className="flex-1 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>{t.backToLobby}</span>
          </button>
          <button
            onClick={onPlayAgain}
            className="flex-1 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{t.playAgain}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
