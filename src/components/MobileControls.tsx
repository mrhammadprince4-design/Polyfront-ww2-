import React, { useRef, useState } from 'react';
import { getStanceParams } from '../game/rules';
import { HudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  visible: boolean;
  onMove: (dx: number, dy: number) => void;
  onLook: (dx: number, dy: number) => void;
  onFireHeld: (held: boolean) => void;
  onToggleAds: () => void;
  onJump: () => void;
  onToggleStance: () => void;
  onReload: () => void;
  onGrenade: () => void;
  onCycleTankView: () => void;
  onCyclePlaneView: () => void;
  onOrdnance: () => void;
  onBoostHeld: (held: boolean) => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  visible,
  onMove,
  onLook,
  onFireHeld,
  onToggleAds,
  onJump,
  onToggleStance,
  onReload,
  onGrenade,
  onCycleTankView,
  onCyclePlaneView,
  onOrdnance,
  onBoostHeld,
}) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const joyTouchId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const lookTouchId = useRef<number | null>(null);
  const lookPrev = useRef({ x: 0, y: 0 });

  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    const touch = e.changedTouches[0];
    if (!touch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    joyTouchId.current = touch.identifier;
    joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(touch.clientX, touch.clientY);
  };

  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) {
        updateJoy(t.clientX, t.clientY);
      }
    }
  };

  const handleJoyEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    joyTouchId.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const updateJoy = (cx: number, cy: number) => {
    const maxR = 44;
    let dx = cx - joyCenter.current.x;
    let dy = cy - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  const handleLookStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    const touch = e.changedTouches[0];
    if (!touch) return;
    lookTouchId.current = touch.identifier;
    lookPrev.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleLookMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        const dx = t.clientX - lookPrev.current.x;
        const dy = t.clientY - lookPrev.current.y;
        lookPrev.current = { x: t.clientX, y: t.clientY };
        onLook(dx * 1.9, dy * 1.9);
      }
    }
  };

  const handleLookEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    lookTouchId.current = null;
  };

  const stanceLabel = getStanceParams(hud.stance).label;
  const planeViewShort =
    hud.planeViewMode === 'chase' ? 'CHASE' : hud.planeViewMode === 'cockpit' ? 'CKPT' : 'SIGHT';

  return (
    <>
      {/* Rotate to Landscape Overlay for portrait phones */}
      <div className="rotate-overlay fixed inset-0 z-50 bg-[#141814] flex-col items-center justify-center p-8 text-center gap-4">
        <svg viewBox="0 0 64 64" className="w-14 h-14 text-[#d4a843] fill-none stroke-current" strokeWidth="2.5">
          <rect x="18" y="8" width="28" height="48" rx="4" />
          <path d="M52 24a20 20 0 0 1 0 16M48 40h6v-6" />
        </svg>
        <h2 className="font-display font-bold text-3xl text-[#f4f1e6]">
          Rotate Your Phone to Landscape
        </h2>
        <p className="text-sm text-[#bfb9a7] max-w-xs">
          Dual-thumb WW2 controls are designed for horizontal landscape play.
        </p>
      </div>

      {visible && (
        <div className="fixed inset-0 z-20 pointer-events-none select-none" style={{ touchAction: 'none' }}>
          {/* Right-side touch-drag camera look pad */}
          <div
            className="fixed right-0 top-0 bottom-0 w-1/2 pointer-events-auto"
            style={{ touchAction: 'none' }}
            onTouchStart={handleLookStart}
            onTouchMove={handleLookMove}
            onTouchEnd={handleLookEnd}
            onTouchCancel={handleLookEnd}
          />

          {/* Compact Mobile HP & Ammo/Flight Readout */}
          <div className="fixed bottom-2 left-1/2 -translate-x-1/2 flex sm:hidden items-center gap-3 hud-panel px-3 py-1">
            <span className="font-mono-num text-sm font-bold text-[#9bc96b]">HP {hud.hp}</span>
            {hud.inPlane ? (
              <>
                <span className="font-mono-num text-xs font-bold text-[#f4f1e6]">
                  {hud.planeSpeed} KT
                </span>
                <span className="font-mono-num text-xs text-[#d4a843]">
                  ALT {hud.planeAltitude}
                </span>
                <span className="font-mono-num text-xs text-[#f0cf7b]">
                  ORD {hud.planeOrdnance}
                </span>
              </>
            ) : (
              <>
                <span className="font-mono-num text-sm font-bold text-[#f4f1e6]">
                  {hud.ammoInMag}/{hud.reserveAmmo}
                </span>
                <span className="font-mono-num text-xs text-[#d4a843]">B:{hud.grenades}</span>
              </>
            )}
          </div>

          {/* Left side: movement / flight steering joystick */}
          <div className="fixed left-4 bottom-6 flex flex-col items-center gap-3 pointer-events-none">
            {!hud.inPlane && (
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onFireHeld(true);
                }}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  onFireHeld(false);
                }}
                onTouchCancel={() => onFireHeld(false)}
                className="pointer-events-auto w-14 h-14 rounded-full bg-[#c94a3c]/85 border-2 border-[#f2c4bc]/75 text-white font-display font-bold text-sm tracking-wider active:scale-95"
                style={{ touchAction: 'none' }}
              >
                FIRE
              </button>
            )}

            <div
              onTouchStart={handleJoyStart}
              onTouchMove={handleJoyMove}
              onTouchEnd={handleJoyEnd}
              onTouchCancel={handleJoyEnd}
              className="pointer-events-auto w-28 h-28 rounded-full bg-black/38 border-2 border-[#d4c6a2]/45 flex items-center justify-center relative"
              style={{ touchAction: 'none' }}
            >
              <div
                className="w-11 h-11 rounded-full bg-[#d4a843]/80 border border-[#f5e1a4]"
                style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
              />
            </div>
          </div>

          {/* Right side: Flight Controls OR Infantry/Tank Controls */}
          {hud.inPlane ? (
            <div className="fixed right-4 bottom-6 flex items-end gap-2.5 pointer-events-none">
              <div className="flex flex-col gap-2 pointer-events-none">
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onBoostHeld(true);
                  }}
                  onTouchEnd={(e) => {
                    e.preventDefault();
                    onBoostHeld(false);
                  }}
                  onTouchCancel={() => onBoostHeld(false)}
                  className={`pointer-events-auto w-14 h-12 rounded-md border font-display font-bold text-xs tracking-wide ${
                    hud.planeBoostActive
                      ? 'bg-[#d4a843] text-[#141814] border-[#f0cf7b]'
                      : 'hud-panel border-[#d4a843]/60 text-[#f5e3a3]'
                  }`}
                  style={{ touchAction: 'none' }}
                >
                  BOOST
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onOrdnance();
                  }}
                  className="pointer-events-auto w-14 h-12 rounded-md hud-panel border-[#e08b3e]/70 text-[#ffbe6b] font-display font-bold text-[10px] leading-tight tracking-wide"
                  style={{ touchAction: 'none' }}
                >
                  <div>{hud.selectedAircraft === 'attacker' ? 'ROCKET' : 'BOMB'}</div>
                  <div className="font-mono-num text-[9px]">{hud.planeOrdnance}</div>
                </button>
              </div>

              <div className="flex flex-col items-center gap-2 pointer-events-none">
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onCyclePlaneView();
                  }}
                  className={`pointer-events-auto px-2 min-w-[60px] h-11 rounded-md border font-display font-bold text-[11px] uppercase leading-tight ${
                    hud.planeViewMode === 'sight'
                      ? 'bg-[#d4a843] text-[#141814] border-[#f0cf7b]'
                      : 'hud-panel border-[#d4a843]/70 text-[#f5e3a3]'
                  }`}
                  style={{ touchAction: 'none' }}
                >
                  <div>VIEW</div>
                  <div className="text-[9px]">{planeViewShort}</div>
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onFireHeld(true);
                  }}
                  onTouchEnd={(e) => {
                    e.preventDefault();
                    onFireHeld(false);
                  }}
                  onTouchCancel={() => onFireHeld(false)}
                  className="pointer-events-auto w-20 h-20 rounded-full bg-[#c94a3c]/90 border-2 border-[#f4c6c0]/80 text-white font-display font-bold text-base leading-tight tracking-wider active:scale-95"
                  style={{ touchAction: 'none' }}
                >
                  FIRE<br />MG
                </button>
              </div>
            </div>
          ) : (
            <div className="fixed right-4 bottom-6 flex items-end gap-2.5 pointer-events-none">
              <div className="flex flex-col gap-2 pointer-events-none">
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onGrenade();
                  }}
                  className="pointer-events-auto w-12 h-12 rounded-md hud-panel text-[#d4a843] font-display font-bold text-xs tracking-wide"
                  style={{ touchAction: 'none' }}
                >
                  BOMB
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onReload();
                  }}
                  className="pointer-events-auto w-12 h-12 rounded-md hud-panel text-[#f4f1e6] font-display font-bold text-xs tracking-wide"
                  style={{ touchAction: 'none' }}
                >
                  RLD
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onToggleStance();
                  }}
                  aria-label={`Change Stance, currently ${stanceLabel}`}
                  className="pointer-events-auto px-2 h-12 min-w-[54px] rounded-md hud-panel border-[#d4a843]/70 text-[#f5e3a3] font-display font-bold text-[11px] leading-tight"
                  style={{ touchAction: 'none' }}
                >
                  {stanceLabel}
                </button>
              </div>

              <div className="flex flex-col items-center gap-2 pointer-events-none">
                <div className="flex gap-2">
                  {hud.inTank ? (
                    <button
                      type="button"
                      onTouchStart={(e) => {
                        e.preventDefault();
                        onCycleTankView();
                      }}
                      className={`pointer-events-auto px-2 min-w-[54px] h-12 rounded-md border font-display font-bold text-[11px] uppercase leading-tight ${
                        hud.tankViewMode === 'scope'
                          ? 'bg-[#d4a843] text-[#141814] border-[#f0cf7b]'
                          : 'hud-panel border-[#d4a843]/70 text-[#f5e3a3]'
                      }`}
                      style={{ touchAction: 'none' }}
                    >
                      <div>VIEW</div>
                      <div className="text-[9px]">
                        {hud.tankViewMode === 'outside' ? 'OUT' : hud.tankViewMode === 'inside' ? 'IN' : 'SCOPE'}
                      </div>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onTouchStart={(e) => {
                        e.preventDefault();
                        onToggleAds();
                      }}
                      className={`pointer-events-auto w-12 h-12 rounded-md border font-display font-bold text-xs ${
                        hud.isAds
                          ? 'bg-[#d4a843] text-[#141814] border-[#f0cf7b]'
                          : 'hud-panel text-[#f4f1e6]'
                      }`}
                      style={{ touchAction: 'none' }}
                    >
                      ADS
                    </button>
                  )}
                  <button
                    type="button"
                    onTouchStart={(e) => {
                      e.preventDefault();
                      onJump();
                    }}
                    className="pointer-events-auto w-14 h-12 rounded-md hud-panel text-[#f4f1e6] font-display font-bold text-xs tracking-wide"
                    style={{ touchAction: 'none' }}
                  >
                    JUMP
                  </button>
                </div>
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.preventDefault();
                    onFireHeld(true);
                  }}
                  onTouchEnd={(e) => {
                    e.preventDefault();
                    onFireHeld(false);
                  }}
                  onTouchCancel={() => onFireHeld(false)}
                  className="pointer-events-auto w-20 h-20 rounded-full bg-[#c94a3c]/90 border-2 border-[#f4c6c0]/80 text-white font-display font-bold text-lg tracking-wider active:scale-95"
                  style={{ touchAction: 'none' }}
                >
                  FIRE
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
