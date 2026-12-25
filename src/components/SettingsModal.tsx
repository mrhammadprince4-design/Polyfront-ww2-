import React from 'react';
import { GameSettings, QualityLevel, TimeOfDay } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (partial: Partial<GameSettings>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        const el = document.documentElement;
        const p = el.requestFullscreen?.();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } else {
        const p = document.exitFullscreen?.();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch {
      // Ignore fullscreen denial in iframes/restricted browsers
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/60">
      <div className="hud-panel-solid w-full max-w-md p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-[#d4c6a2]/20 pb-2.5">
          <h2 className="font-display font-bold text-2xl tracking-wide text-[#f4f1e6]">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 text-xs font-semibold text-[#cfc9b8] hover:text-white border border-[#d4c6a2]/25 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Look Sensitivity */}
        <label className="flex flex-col gap-1.5 text-xs text-[#dfdacf]">
          <div className="flex justify-between">
            <span>Aim Sensitivity</span>
            <span className="font-mono-num text-[#d4a843]">{settings.sensitivity.toFixed(1)}×</span>
          </div>
          <input
            type="range"
            min={0.3}
            max={2.5}
            step={0.1}
            value={settings.sensitivity}
            onChange={(e) => onChange({ sensitivity: parseFloat(e.target.value) })}
            className="tactical-slider"
          />
        </label>

        {/* FOV */}
        <label className="flex flex-col gap-1.5 text-xs text-[#dfdacf]">
          <div className="flex justify-between">
            <span>Field of View (FOV)</span>
            <span className="font-mono-num text-[#d4a843]">{Math.round(settings.fov)}°</span>
          </div>
          <input
            type="range"
            min={58}
            max={96}
            step={1}
            value={settings.fov}
            onChange={(e) => onChange({ fov: parseFloat(e.target.value) })}
            className="tactical-slider"
          />
        </label>

        {/* Audio Volume */}
        <label className="flex flex-col gap-1.5 text-xs text-[#dfdacf]">
          <div className="flex justify-between">
            <span>Audio Volume</span>
            <span className="font-mono-num text-[#d4a843]">
              {settings.muted ? 'MUTED' : `${Math.round(settings.volume * 100)}%`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.muted ? 0 : settings.volume}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              onChange({ volume: v, muted: v === 0 });
            }}
            className="tactical-slider"
          />
        </label>

        {/* Graphics Quality */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-[#dfdacf]">Graphics Quality</span>
          <div className="grid grid-cols-3 gap-1.5">
            {(['low', 'medium', 'high'] as QualityLevel[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChange({ quality: q })}
                className={`py-1.5 text-xs font-semibold uppercase border cursor-pointer ${
                  settings.quality === q
                    ? 'bg-[#d4a843] text-[#141814] border-[#f0cf7b]'
                    : 'bg-[#191e19] text-[#d1ccc0] border-[#d4c6a2]/18 hover:bg-[#232a22]'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Time of Day */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-[#dfdacf]">Time of Day</span>
          <div className="grid grid-cols-4 gap-1.5">
            {(['dawn', 'noon', 'afternoon', 'dusk'] as TimeOfDay[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onChange({ timeOfDay: t })}
                className={`py-1.5 text-[11px] font-semibold uppercase border cursor-pointer ${
                  settings.timeOfDay === t
                    ? 'bg-[#d4a843] text-[#141814] border-[#f0cf7b]'
                    : 'bg-[#191e19] text-[#d1ccc0] border-[#d4c6a2]/18 hover:bg-[#232a22]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Toggles */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => onChange({ invertY: !settings.invertY })}
            className={`py-2 px-3 border text-left font-medium cursor-pointer ${
              settings.invertY
                ? 'bg-[#2a3426] border-[#d4a843] text-[#f5f2e6]'
                : 'bg-[#191e19] border-[#d4c6a2]/18 text-[#d1ccc0]'
            }`}
          >
            Invert Y: {settings.invertY ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => onChange({ showTouchControls: !settings.showTouchControls })}
            className={`py-2 px-3 border text-left font-medium cursor-pointer ${
              settings.showTouchControls
                ? 'bg-[#2a3426] border-[#d4a843] text-[#f5f2e6]'
                : 'bg-[#191e19] border-[#d4c6a2]/18 text-[#d1ccc0]'
            }`}
          >
            Touch Pad: {settings.showTouchControls ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => onChange({ dynamicCycle: !settings.dynamicCycle })}
            className={`py-2 px-3 border text-left font-medium cursor-pointer ${
              settings.dynamicCycle
                ? 'bg-[#2a3426] border-[#d4a843] text-[#f5f2e6]'
                : 'bg-[#191e19] border-[#d4c6a2]/18 text-[#d1ccc0]'
            }`}
          >
            Time Cycle: {settings.dynamicCycle ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => onChange({ weatherEnabled: !settings.weatherEnabled })}
            className={`py-2 px-3 border text-left font-medium cursor-pointer ${
              settings.weatherEnabled
                ? 'bg-[#2a3426] border-[#d4a843] text-[#f5f2e6]'
                : 'bg-[#191e19] border-[#d4c6a2]/18 text-[#d1ccc0]'
            }`}
          >
            Weather: {settings.weatherEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="w-full py-2.5 bg-[#242c24] hover:bg-[#2f392f] border border-[#d4c6a2]/28 text-xs font-semibold uppercase tracking-wider text-[#f4f1e6] cursor-pointer"
        >
          Toggle Fullscreen
        </button>
      </div>
    </div>
  );
};
