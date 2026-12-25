import React from 'react';
import { MatchStats } from '../game/types';

interface MatchModalProps {
  variant: 'paused' | 'gameover';
  stats: MatchStats | null;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onTitle: () => void;
}

export const MatchModal: React.FC<MatchModalProps> = ({
  variant,
  stats,
  onResume,
  onRestart,
  onOpenSettings,
  onTitle,
}) => {
  const isVictory = stats?.winner === 'allies';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/62">
      <div className="hud-panel-solid w-full max-w-md p-6 flex flex-col gap-5 text-center">
        {variant === 'paused' ? (
          <>
            <h2 className="font-display font-bold text-4xl tracking-wide text-[#f4f1e6]">
              Paused
            </h2>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 bg-[#d4a843] hover:bg-[#e1b752] text-[#141814] font-display font-bold text-xl uppercase tracking-wider cursor-pointer"
              >
                Resume Battle
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full py-2.5 bg-[#1f261e] hover:bg-[#2a3329] border border-[#d4c6a2]/22 text-sm font-medium text-[#e6e2d5] cursor-pointer"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full py-2.5 bg-[#1f261e] hover:bg-[#2a3329] border border-[#d4c6a2]/22 text-sm font-medium text-[#e6e2d5] cursor-pointer"
              >
                Restart Match
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="w-full py-2.5 text-sm text-[#bab5a5] hover:text-white cursor-pointer"
              >
                Return to Title
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <h2
                className={`font-display font-bold text-5xl tracking-wide ${
                  isVictory ? 'text-[#d4a843]' : 'text-[#e0655a]'
                }`}
              >
                {isVictory ? 'Victory' : 'Defeat'}
              </h2>
              <p className="text-xs text-[#bbb6a6] mt-1">
                {stats?.mapName} · {stats?.mode === 'tank' ? 'Tank Battle' : 'Simple Battle'} · Allies{' '}
                {stats?.alliedTickets} — Axis {stats?.axisTickets}
              </p>
            </div>

            {stats && (
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-[#181d18] border border-[#d4c6a2]/16 p-3">
                  <div className="font-mono-num text-2xl font-bold text-[#f4f1e6]">
                    {stats.kills}
                  </div>
                  <div className="text-[10px] tracking-widest text-[#aaa595]">KILLS</div>
                </div>
                <div className="bg-[#181d18] border border-[#d4c6a2]/16 p-3">
                  <div className="font-mono-num text-2xl font-bold text-[#f4f1e6]">
                    {stats.captures}
                  </div>
                  <div className="text-[10px] tracking-widest text-[#aaa595]">FLAGS</div>
                </div>
                <div className="bg-[#181d18] border border-[#d4c6a2]/16 p-3">
                  <div className="font-mono-num text-2xl font-bold text-[#d4a843]">
                    {stats.score}
                  </div>
                  <div className="text-[10px] tracking-widest text-[#aaa595]">SCORE</div>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="w-full py-3 bg-[#d4a843] hover:bg-[#e1b752] text-[#141814] font-display font-bold text-xl uppercase tracking-wider cursor-pointer"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="w-full py-2.5 bg-[#1f261e] hover:bg-[#2a3329] border border-[#d4c6a2]/22 text-sm font-medium text-[#e6e2d5] cursor-pointer"
              >
                Change Map / Mode
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
