import React from 'react';
import { CustomMapData, GameMode, MapId, MAP_ORDER, MAPS } from '../game/types';

interface TitleScreenProps {
  mode: GameMode;
  mapId: MapId;
  customMaps: CustomMapData[];
  onSelectMode: (mode: GameMode) => void;
  onSelectMap: (mapId: MapId) => void;
  onStart: () => void;
  onOpenEditor: () => void;
  onPlayCustomMap: (map: CustomMapData) => void;
  onEditCustomMap: (map: CustomMapData) => void;
  onDeleteCustomMap: (id: string) => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  mode,
  mapId,
  customMaps,
  onSelectMode,
  onSelectMap,
  onStart,
  onOpenEditor,
  onPlayCustomMap,
  onEditCustomMap,
  onDeleteCustomMap,
  onOpenSettings,
}) => {
  const activeMap = MAPS[mapId];

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-7 pointer-events-none overflow-y-auto">
      {/* Left gradient scrim for strong legibility over live daylight sky */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(14,18,14,0.86) 0%, rgba(14,18,14,0.52) 42%, rgba(14,18,14,0.08) 76%, rgba(14,18,14,0.34) 100%)',
        }}
      />

      {/* Top row: subtle utility settings button */}
      <div className="relative z-10 flex items-center justify-end">
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open Settings"
          className="pointer-events-auto hud-panel flex items-center gap-2 px-3 py-1.5 text-xs font-medium tracking-wider text-[#e8e5d8] hover:bg-[#232a22] transition-colors cursor-pointer whitespace-nowrap"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          Settings
        </button>
      </div>

      {/* Main Content Row */}
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 my-auto py-2">
        {/* Left-aligned title lockup & primary controls */}
        <div className="flex flex-col items-start max-w-[500px] w-full gap-4">
          {/* Bespoke inline SVG Title Lockup */}
          <svg
            viewBox="0 0 360 92"
            className="w-[240px] sm:w-[310px] h-auto"
            role="img"
            aria-label="FRONT44"
          >
            <path d="M8 22 L34 10 L60 22 L60 54 L34 74 L8 54 Z" fill="#181c17" stroke="#d4a843" strokeWidth="3" />
            <path d="M34 22 L38.5 34 L51 34 L41 42 L45 54 L34 46.5 L23 54 L27 42 L17 34 L29.5 34 Z" fill="#d4a843" />
            <text
              x="78"
              y="58"
              fill="#f4f1e6"
              fontFamily="Barlow Condensed, Arial Narrow, sans-serif"
              fontWeight="700"
              fontSize="64"
              letterSpacing="4"
            >
              FRONT
            </text>
            <text
              x="246"
              y="58"
              fill="#d4a843"
              fontFamily="Barlow Condensed, Arial Narrow, sans-serif"
              fontWeight="700"
              fontSize="64"
              letterSpacing="2"
            >
              44
            </text>
            <rect x="78" y="68" width="236" height="3" fill="#d4a843" />
            <text
              x="78"
              y="85"
              fill="#cfc9b6"
              fontFamily="Public Sans, sans-serif"
              fontWeight="600"
              fontSize="11.5"
              letterSpacing="3.4"
            >
              GROUND · ARMOR · AIR COMBAT
            </text>
          </svg>

          {/* Battle Mode Selector (2x2 grid: 2 Ground + 2 Air modes) */}
          <div className="pointer-events-auto flex flex-col gap-1.5 w-full">
            <span className="text-[11px] font-semibold tracking-widest text-[#cfc9b6] uppercase">
              Battle Mode
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onSelectMode('simple')}
                className={`px-2.5 py-2 text-left transition-colors cursor-pointer border ${
                  mode === 'simple'
                    ? 'bg-[#d4a843] text-[#141814] border-[#d4a843]'
                    : 'hud-panel text-[#ebe7da] hover:bg-[#232a22]'
                }`}
              >
                <div className="font-display font-bold text-base sm:text-lg leading-tight tracking-wide whitespace-nowrap">
                  Simple Battle
                </div>
                <div className={`text-[10.5px] leading-snug ${mode === 'simple' ? 'text-[#2b291a]' : 'text-[#b5b0a0]'}`}>
                  Infantry Conquest · Flags A–E
                </div>
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('tank')}
                className={`px-2.5 py-2 text-left transition-colors cursor-pointer border ${
                  mode === 'tank'
                    ? 'bg-[#d4a843] text-[#141814] border-[#d4a843]'
                    : 'hud-panel text-[#ebe7da] hover:bg-[#232a22]'
                }`}
              >
                <div className="font-display font-bold text-base sm:text-lg leading-tight tracking-wide whitespace-nowrap">
                  Tank Battle
                </div>
                <div className={`text-[10.5px] leading-snug ${mode === 'tank' ? 'text-[#2b291a]' : 'text-[#b5b0a0]'}`}>
                  Sherman vs Tiger + Bazookas
                </div>
              </button>
              <button
                type="button"
                data-mode="dogfight"
                onClick={() => onSelectMode('dogfight')}
                className={`px-2.5 py-2 text-left transition-colors cursor-pointer border ${
                  mode === 'dogfight'
                    ? 'bg-[#d4a843] text-[#141814] border-[#d4a843]'
                    : 'hud-panel text-[#ebe7da] hover:bg-[#232a22]'
                }`}
              >
                <div className="font-display font-bold text-base sm:text-lg leading-tight tracking-wide whitespace-nowrap">
                  Dogfight
                </div>
                <div className={`text-[10.5px] leading-snug ${mode === 'dogfight' ? 'text-[#2b291a]' : 'text-[#b5b0a0]'}`}>
                  Air vs Air · WW2 Fighters
                </div>
              </button>
              <button
                type="button"
                data-mode="airstrike"
                onClick={() => onSelectMode('airstrike')}
                className={`px-2.5 py-2 text-left transition-colors cursor-pointer border ${
                  mode === 'airstrike'
                    ? 'bg-[#d4a843] text-[#141814] border-[#d4a843]'
                    : 'hud-panel text-[#ebe7da] hover:bg-[#232a22]'
                }`}
              >
                <div className="font-display font-bold text-base sm:text-lg leading-tight tracking-wide whitespace-nowrap">
                  Air Strike
                </div>
                <div className={`text-[10.5px] leading-snug ${mode === 'airstrike' ? 'text-[#2b291a]' : 'text-[#b5b0a0]'}`}>
                  Planes + Tanks, Bunkers & AA
                </div>
              </button>
            </div>
          </div>

          {/* 8-Map Selector (4×2 compact grid) */}
          <div className="pointer-events-auto flex flex-col gap-1.5 w-full">
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-semibold tracking-widest text-[#cfc9b6] uppercase">
                Battlefield (8 Maps)
              </span>
              <span className="text-[11px] text-[#b9b4a3]">
                {activeMap.theater} · 600×600
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {MAP_ORDER.map((id) => {
                const m = MAPS[id];
                const selected = id === mapId;
                const shortName = id === 'rail-yard' ? 'Rail Yard' : m.name;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectMap(id)}
                    className={`px-2 py-1.5 text-left transition-colors cursor-pointer border ${
                      selected
                        ? 'bg-[#2a3327] text-[#f5f2e6] border-[#d4a843]'
                        : 'hud-panel text-[#d1ccc0] hover:bg-[#232a22]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span
                        className="inline-block w-2.5 h-2.5 shrink-0 border border-black/40"
                        style={{ backgroundColor: m.swatchHex }}
                      />
                      <span className="text-[11px] font-semibold truncate">{shortName}</span>
                    </div>
                    <div className="text-[10px] text-[#a7a292] truncate">{m.theater}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#c7c2b2] leading-snug hud-text-shadow">
              {activeMap.description}
            </p>
          </div>

          {/* Primary CTAs */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2.5 mt-0.5">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="px-7 py-2.5 bg-[#d4a843] hover:bg-[#e1b752] text-[#141814] font-display font-bold text-2xl tracking-wider uppercase transition-colors cursor-pointer border border-[#f0cf7b] whitespace-nowrap"
            >
              Start Battle
            </button>
            <button
              type="button"
              data-editor="true"
              onClick={onOpenEditor}
              className="px-5 py-2.5 hud-panel hover:bg-[#262f25] text-[#f4f1e6] font-display font-bold text-xl tracking-wider uppercase transition-colors cursor-pointer border border-[#d4c6a2]/40 whitespace-nowrap"
            >
              Map Editor
            </button>
          </div>
        </div>

        {/* Saved Custom Maps List (appears cleanly on the right when saved maps exist) */}
        {customMaps.length > 0 && (
          <div className="pointer-events-auto hud-panel p-3 w-full lg:w-[270px] max-h-[260px] flex flex-col gap-2 self-start lg:self-end">
            <div className="flex items-baseline justify-between border-b border-[#d4c6a2]/20 pb-1.5">
              <span className="text-[11px] font-semibold tracking-widest text-[#d4a843] uppercase">
                Custom Maps
              </span>
              <span className="text-[10px] font-mono-num text-[#b5b0a0]">
                {customMaps.length} saved
              </span>
            </div>
            <div className="flex flex-col gap-1.5 overflow-y-auto pr-0.5">
              {customMaps.map((cm) => (
                <div
                  key={cm.id}
                  className="bg-[#161c16] border border-[#d4c6a2]/18 px-2 py-1.5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#f4f1e6] truncate">
                      {cm.name}
                    </span>
                    <span className="text-[10px] text-[#a7a292] shrink-0">
                      {cm.objects.length} obj
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onPlayCustomMap(cm)}
                      className="flex-1 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#d4a843] text-[#141814] cursor-pointer hover:bg-[#e1b752]"
                    >
                      Play Map
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditCustomMap(cm)}
                      className="px-2 py-0.5 text-[10px] font-semibold uppercase text-[#dfdacf] border border-[#d4c6a2]/25 hover:bg-[#262f25] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomMap(cm.id)}
                      aria-label={`Delete ${cm.name}`}
                      className="px-1.5 py-0.5 text-[10px] font-semibold text-[#ff9b95] border border-[#d9534f]/40 hover:bg-[#3a201f] cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Flat control hint line at bottom safe margin */}
      <div className="relative z-10 text-xs text-[#d6d1c0] hud-text-shadow tracking-wide">
        WASD Move · Mouse Aim · LMB Fire · RMB Zoom · V Tank View · C Stance · Space Jump · G Bomb · R Reload · Esc Pause
      </div>
    </div>
  );
};
