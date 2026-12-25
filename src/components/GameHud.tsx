import React, { useEffect, useRef, useState } from 'react';
import { isAirMode } from '../game/flight';
import { getStanceParams } from '../game/rules';
import { HudSnapshot, MAPS, WeaponSlotKind } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenSettings: () => void;
  onSwitchSlot: (slot: WeaponSlotKind) => void;
  onToggleTank: () => void;
  onCycleTankView: () => void;
  onCyclePlaneView: () => void;
  onTriggerOrdnance: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
  onOpenSettings,
  onSwitchSlot,
  onToggleTank,
  onCycleTankView,
  onCyclePlaneView,
  onTriggerOrdnance,
}) => {
  const [controlsOpen, setControlsOpen] = useState(false);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const airMode = isAirMode(hud.mode);
  const ghostHpRef = useRef(hud.hp);

  if (hud.hp > ghostHpRef.current) ghostHpRef.current = hud.hp;
  else ghostHpRef.current += (hud.hp - ghostHpRef.current) * 0.2;

  // Draw tactical square minimap (ground modes) OR circular heading-up rotating air radar (air modes)
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);

    if (airMode) {
      const r = size / 2;
      const cx = r;
      const cy = r;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
      ctx.clip();

      // Dark tinted radar scope face
      ctx.fillStyle = 'rgba(11, 20, 14, 0.9)';
      ctx.fillRect(0, 0, size, size);

      // Subtle concentric range rings & crosshair axes
      ctx.strokeStyle = 'rgba(130, 210, 145, 0.24)';
      ctx.lineWidth = 1;
      for (const frac of [0.33, 0.66, 0.94]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, size);
      ctx.moveTo(0, cy);
      ctx.lineTo(size, cy);
      ctx.stroke();

      // Faint rotating sweep wedge
      const sweep = hud.radarSweepAngle;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(sweep);
      ctx.fillStyle = 'rgba(130, 225, 150, 0.14)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 0.96, -0.45, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(165, 250, 180, 0.55)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.96, 0);
      ctx.stroke();
      ctx.restore();

      // Blips
      for (const blip of hud.radarBlips) {
        const bx = cx + blip.rx * (r - 4);
        const by = cy - blip.ry * (r - 4);

        if (blip.kind === 'flak-alert') {
          ctx.strokeStyle = `rgba(255, 150, 56, ${blip.alpha.toFixed(2)})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(bx, by, 5 + (1 - blip.alpha) * 5, 0, Math.PI * 2);
          ctx.stroke();
          continue;
        }

        if (blip.kind === 'ground-target') {
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#f2b844';
          ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
          ctx.restore();
          continue;
        }

        const isEnemy = blip.kind === 'enemy-plane';
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(blip.heading);
        ctx.fillStyle = isEnemy ? '#ff5f57' : '#58a8ff';
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(3.8, 3.6);
        ctx.lineTo(-3.8, 3.6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Altitude clue (+ above, - below) on enemy planes
        if (isEnemy && blip.altState !== 'level') {
          ctx.fillStyle = '#ffe5e0';
          ctx.font = 'bold 9px IBM Plex Mono, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(blip.altState === 'above' ? '+' : '−', bx + 6, by - 5);
        }
      }

      // Centered player chevron pointing straight up (heading-up radar)
      ctx.fillStyle = '#f8e16c';
      ctx.strokeStyle = '#101410';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6.5);
      ctx.lineTo(cx + 4.5, cy + 4.5);
      ctx.lineTo(cx, cy + 2);
      ctx.lineTo(cx - 4.5, cy + 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      // Crisp outer brass-dark radar bezel
      ctx.strokeStyle = 'rgba(212, 168, 67, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny top heading tick triangle on bezel (avoids overlapping clamped blips)
      ctx.fillStyle = '#d4a843';
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx - 4, 6);
      ctx.lineTo(cx + 4, 6);
      ctx.closePath();
      ctx.fill();
      return;
    }

    const cfg = MAPS[hud.mapId];
    ctx.fillStyle = 'rgba(18, 24, 18, 0.92)';
    ctx.fillRect(0, 0, size, size);

    // Subtle map biome tint
    ctx.fillStyle = cfg.swatchHex;
    ctx.globalAlpha = 0.24;
    ctx.fillRect(0, 0, size, size);
    ctx.globalAlpha = 1;

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const p = (size / 4) * i;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    const toPx = (wx: number, wz: number) => ({
      px: ((wx + 300) / 600) * size,
      py: ((wz + 300) / 600) * size,
    });

    // Flags A-E
    for (const f of hud.flags) {
      const { px, py } = toPx(f.x, f.z);
      ctx.fillStyle =
        f.owner === 'allies' ? '#4a90d9' : f.owner === 'axis' ? '#d9534f' : '#e0dbd0';
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111511';
      ctx.font = 'bold 8.5px IBM Plex Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.id, px, py + 0.5);
    }

    // Bots & Tanks
    for (const ent of hud.entities) {
      const { px, py } = toPx(ent.x, ent.z);
      ctx.fillStyle = ent.team === 'allies' ? '#6cb2ff' : '#ef655e';
      if (ent.isTank) {
        ctx.fillRect(px - 3.5, py - 3.5, 7, 7);
      } else {
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player chevron
    const pl = toPx(hud.playerX, hud.playerZ);
    ctx.save();
    ctx.translate(pl.px, pl.py);
    ctx.rotate(-hud.playerYaw);
    ctx.fillStyle = '#f8e16c';
    ctx.strokeStyle = '#141814';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 4.5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [hud, airMode]);

  const stanceInfo = getStanceParams(hud.stance);
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHpRef.current / Math.max(1, hud.maxHp)) * 100));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Red Damage Vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: hud.damageFlash,
            background:
              'radial-gradient(circle at center, rgba(180,25,20,0) 48%, rgba(195,28,22,0.72) 100%)',
          }}
        />
      )}

      {/* Scoped Sniper Reticle Overlay */}
      {hud.isScoped && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full relative"
            style={{
              background:
                'radial-gradient(circle at center, rgba(0,0,0,0) 24%, rgba(0,0,0,0.96) 25.2%, rgba(0,0,0,0.99) 100%)',
            }}
          >
            <div className="absolute left-0 right-0 top-1/2 h-px bg-black/90" />
            <div className="absolute top-0 bottom-0 left-1/2 w-px bg-black/90" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#e05245]" />
          </div>
        </div>
      )}

      {/* Tank View 2: Inside Commander / Viewport Slit Overlay */}
      {hud.inTank && hud.tankViewMode === 'inside' && hud.hp > 0 && (
        <div className="fixed inset-0 pointer-events-none">
          <div className="absolute inset-x-0 top-0 h-[16%] bg-[#131712]/92 border-b-4 border-[#323a2f]" />
          <div className="absolute inset-x-0 bottom-0 h-[18%] bg-[#111510]/94 border-t-4 border-[#323a2f]" />
          <div className="absolute inset-y-[16%] left-0 w-[10%] bg-[#131712]/90 border-r-4 border-[#323a2f]" />
          <div className="absolute inset-y-[16%] right-0 w-[10%] bg-[#131712]/90 border-l-4 border-[#323a2f]" />
          <div className="absolute left-[10%] top-[16%] w-10 h-10 border-l-4 border-t-4 border-[#4d5646]/70" />
          <div className="absolute right-[10%] top-[16%] w-10 h-10 border-r-4 border-t-4 border-[#4d5646]/70" />
          <div className="absolute left-[10%] bottom-[18%] w-10 h-10 border-l-4 border-b-4 border-[#4d5646]/70" />
          <div className="absolute right-[10%] bottom-[18%] w-10 h-10 border-r-4 border-b-4 border-[#4d5646]/70" />
          <div className="absolute left-1/2 top-[17.5%] -translate-x-1/2 px-2.5 py-0.5 bg-[#111510]/85 border border-[#4d5646]/70 text-[10px] font-mono-num tracking-[0.25em] text-[#c5d2b5]">
            COMMANDER HATCH
          </div>
        </div>
      )}

      {/* Tank View 3: Barrel Gunner ("Nali") Scope Reticle Overlay */}
      {hud.inTank && hud.tankViewMode === 'scope' && hud.hp > 0 && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full relative"
            style={{
              background:
                'radial-gradient(circle at center, rgba(16,22,16,0.04) 28.8%, rgba(6,8,6,0.995) 29.8%, rgba(4,6,4,1) 100%)',
            }}
          >
            {/* Outer brass-dark reticle ring */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[56vmin] h-[56vmin] rounded-full border-2 border-[#3c4338]" />
            {/* Main crosshairs */}
            <div className="absolute left-1/2 -translate-x-1/2 top-1/2 h-px w-[56vmin] bg-black/85" />
            <div className="absolute top-1/2 -translate-y-1/2 left-1/2 w-px h-[56vmin] bg-black/85" />
            {/* Rangefinder horizontal ticks */}
            {[28, 56, 84, 112].map((off) => (
              <React.Fragment key={off}>
                <div
                  className="absolute left-1/2 -translate-x-1/2 h-px bg-black/85"
                  style={{ top: `calc(50% + ${off}px)`, width: `${Math.max(12, 46 - off * 0.25)}px` }}
                />
                <span
                  className="absolute text-[9px] font-mono-num font-semibold text-[#f0cf7b] bg-black/55 px-1 rounded-sm"
                  style={{ top: `calc(50% + ${off - 6}px)`, left: `calc(50% + 26px)` }}
                >
                  {off * 4}m
                </span>
              </React.Fragment>
            ))}
            {/* Horizontal lead ticks */}
            {[-90, -45, 45, 90].map((off) => (
              <div
                key={off}
                className="absolute top-1/2 -translate-y-1/2 w-px h-2.5 bg-black/85"
                style={{ left: `calc(50% + ${off}px)` }}
              />
            ))}
            {/* Reload progress arc inside scope */}
            {hud.tankShellReady < 1 && (
              <svg viewBox="0 0 80 80" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 -rotate-90">
                <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2.5" />
                <circle
                  cx="40"
                  cy="40"
                  r="34"
                  fill="none"
                  stroke="#d4a843"
                  strokeWidth="2.5"
                  strokeDasharray={2 * Math.PI * 34}
                  strokeDashoffset={2 * Math.PI * 34 * (1 - hud.tankShellReady)}
                />
              </svg>
            )}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#e6bd56]" />
            <div className="absolute left-1/2 top-[18%] -translate-x-1/2 px-2.5 py-0.5 bg-black/80 border border-[#3c4338] text-[10px] font-mono-num tracking-[0.28em] text-[#e6bd56]">
              75MM GUNNER
            </div>
          </div>
        </div>
      )}

      {/* Sky Diamond Markers & Lead Target Indicator (Air Modes) */}
      {hud.inPlane && hud.hp > 0 && (
        <div className="fixed inset-0 pointer-events-none">
          {hud.skyMarkers.map((m) => {
            const isAlly = m.kind === 'ally-plane';
            const isEnemy = m.kind === 'enemy-plane';
            const color = isAlly ? '#58a8ff' : isEnemy ? '#ff5f57' : '#f2b844';
            return (
              <div
                key={m.id}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                style={{ left: `${m.sx * 100}%`, top: `${m.sy * 100}%` }}
              >
                <div
                  className="w-3 h-3 border-[1.8px] rotate-45"
                  style={{ borderColor: color, backgroundColor: 'rgba(10,14,10,0.35)' }}
                />
                <span
                  className="font-mono-num text-[9px] font-bold leading-none mt-1 hud-text-shadow"
                  style={{ color }}
                >
                  {m.label ? `${m.label} ` : ''}{m.dist}m
                </span>
              </div>
            );
          })}

          {hud.leadIndicator && (
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
              style={{ left: `${hud.leadIndicator.sx * 100}%`, top: `${hud.leadIndicator.sy * 100}%` }}
            >
              <div className="w-6 h-6 rounded-full border-2 border-[#f8e16c]/90 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-[#ff5f57]" />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Plane View 2: Cockpit Canopy Frame Overlay */}
      {hud.inPlane && hud.planeViewMode === 'cockpit' && hud.hp > 0 && (
        <div className="fixed inset-0 pointer-events-none">
          <div className="absolute inset-x-0 top-0 h-[10%] border-b-[5px] border-[#1f261e]" />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
            <line x1="25" y1="10" x2="10" y2="87" stroke="#1f261e" strokeWidth="0.65" />
            <line x1="75" y1="10" x2="90" y2="87" stroke="#1f261e" strokeWidth="0.65" />
          </svg>
          <div className="absolute inset-x-0 bottom-0 h-[14%] bg-[#141913]/85 border-t-4 border-[#323a2f]" />
          <div className="absolute left-1/2 top-[11%] -translate-x-1/2 px-2.5 py-0.5 bg-[#111510]/80 border border-[#4d5646]/70 text-[10px] font-mono-num tracking-[0.25em] text-[#c5d2b5]">
            COCKPIT CANOPY
          </div>
        </div>
      )}

      {/* Plane View 3: Airborne Reflector Gunsight / Bombsight Zoom Reticle */}
      {hud.inPlane && hud.planeViewMode === 'sight' && hud.hp > 0 && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full relative"
            style={{
              background:
                'radial-gradient(circle at center, rgba(10,16,12,0) 36%, rgba(8,11,8,0.22) 68%, rgba(5,7,5,0.48) 100%)',
            }}
          >
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[52vmin] h-[52vmin] rounded-full border-2 border-[#f0cf7b]/85 shadow-sm" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[26vmin] h-[26vmin] rounded-full border border-[#f0cf7b]/65" />
            <div className="absolute left-1/2 -translate-x-1/2 top-1/2 h-[1.5px] w-[58vmin] bg-[#f5e1a4]/65" />
            <div className="absolute top-1/2 -translate-y-1/2 left-1/2 w-[1.5px] h-[58vmin] bg-[#f5e1a4]/65" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-[#ff6652]" />
            <div className="absolute left-1/2 top-[18%] -translate-x-1/2 px-2.5 py-0.5 bg-black/70 border border-[#d4a843]/70 text-[10px] font-mono-num tracking-[0.26em] text-[#f0cf7b]">
              {hud.selectedAircraft === 'bomber' ? 'BOMB SIGHT' : 'GUN SIGHT'} · 2.4×
            </div>
          </div>
        </div>
      )}

      {/* Center Crosshair & Hitmarker */}
      {!hud.isScoped && !(hud.inTank && hud.tankViewMode === 'scope') && !(hud.inPlane && hud.planeViewMode === 'sight') && hud.hp > 0 && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          {hud.inTank ? (
            <svg viewBox="0 0 64 64" className="w-16 h-16">
              <circle cx="32" cy="32" r="22" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
              <circle
                cx="32"
                cy="32"
                r="22"
                fill="none"
                stroke={hud.tankShellReady >= 1 ? 'rgba(212,168,67,0.9)' : '#e6a23c'}
                strokeWidth="2"
                transform="rotate(-90 32 32)"
                strokeDasharray={2 * Math.PI * 22}
                strokeDashoffset={2 * Math.PI * 22 * (1 - hud.tankShellReady)}
              />
              <line x1="6" y1="32" x2="22" y2="32" stroke="rgba(212,168,67,0.9)" strokeWidth="1.5" />
              <line x1="42" y1="32" x2="58" y2="32" stroke="rgba(212,168,67,0.9)" strokeWidth="1.5" />
              <line x1="32" y1="6" x2="32" y2="22" stroke="rgba(212,168,67,0.9)" strokeWidth="1.5" />
              <line x1="32" y1="42" x2="32" y2="58" stroke="rgba(212,168,67,0.9)" strokeWidth="1.5" />
              <circle cx="32" cy="32" r="2" fill="#f5e6a8" />
            </svg>
          ) : (
            <svg viewBox="0 0 32 32" className="w-8 h-8">
              <line x1="16" y1={hud.isAds ? '10' : '6'} x2="16" y2="13" stroke="rgba(255,255,255,0.9)" strokeWidth="1.8" />
              <line x1="16" y1="19" x2="16" y2={hud.isAds ? '22' : '26'} stroke="rgba(255,255,255,0.9)" strokeWidth="1.8" />
              <line x1={hud.isAds ? '10' : '6'} y1="16" x2="13" y2="16" stroke="rgba(255,255,255,0.9)" strokeWidth="1.8" />
              <line x1="19" y1="16" x2={hud.isAds ? '22' : '26'} y2="16" stroke="rgba(255,255,255,0.9)" strokeWidth="1.8" />
              <circle cx="16" cy="16" r="1.4" fill="#d4a843" />
            </svg>
          )}
          {hud.hitmarker > 0.05 && (
            <svg
              viewBox="0 0 32 32"
              className="w-8 h-8 absolute inset-0"
              style={{ opacity: hud.hitmarker }}
            >
              <g stroke={hud.hitmarkerKill ? '#ff5544' : '#ffffff'} strokeWidth="2.4" strokeLinecap="round">
                <line x1="8" y1="8" x2="13" y2="13" />
                <line x1="24" y1="8" x2="19" y2="13" />
                <line x1="8" y1="24" x2="13" y2="19" />
                <line x1="24" y1="24" x2="19" y2="19" />
              </g>
            </svg>
          )}
        </div>
      )}

      {/* Flag Capture Progress Indicator */}
      {hud.capturingFlag && (
        <div className="fixed left-1/2 top-[22%] -translate-x-1/2 hud-panel px-4 py-1.5 flex items-center gap-3">
          <span className="font-display font-bold text-lg text-[#f4f1e6]">
            FLAG {hud.capturingFlag.id}
          </span>
          <div className="w-28 h-2 bg-black/50 relative overflow-hidden">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${Math.round(Math.abs(hud.capturingFlag.progress) * 100)}%`,
                backgroundColor: hud.capturingFlag.progress >= 0 ? '#4a90d9' : '#d9534f',
              }}
            />
          </div>
          <span className="font-mono-num text-xs text-[#e8e3d5]">
            {Math.round(Math.abs(hud.capturingFlag.progress) * 100)}%
          </span>
        </div>
      )}

      {/* Tank Enter Prompt */}
      {hud.nearbyTankPrompt && !hud.inTank && (
        <div className="fixed left-1/2 bottom-[24%] -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            onClick={onToggleTank}
            className="hud-panel px-4 py-1.5 text-xs font-semibold tracking-wider text-[#f5e39e] hover:bg-[#2a3326] cursor-pointer"
          >
            [F] Enter Allied Tank
          </button>
        </div>
      )}

      {/* Death Banner */}
      {hud.hp <= 0 && (
        <div className="fixed inset-x-0 top-1/2 -translate-y-1/2 flex justify-center">
          <div className="hud-panel-solid px-6 py-3 text-center">
            <div className="font-display font-bold text-3xl text-[#e26358] tracking-wide">
              KIA
            </div>
            <div className="text-xs text-[#cbc6b6] mt-0.5">
              Opening deploy screen…
            </div>
          </div>
        </div>
      )}

      {/* Top-Center: Team Ticket Bars & Flags A-E */}
      <div className="fixed top-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div className="hud-panel flex items-center gap-2.5 px-3 py-1.5">
          <span className="font-mono-num text-sm font-semibold text-[#76b4ff]">
            {hud.alliedTickets}
          </span>
          <div className="w-20 sm:w-28 h-2.5 bg-black/60 overflow-hidden flex justify-end">
            <div
              className="h-full bg-[#4a90d9]"
              style={{ width: `${(hud.alliedTickets / hud.maxTickets) * 100}%` }}
            />
          </div>
          <span className="font-display font-bold text-sm text-[#e0dcd0] tracking-wider">
            VS
          </span>
          <div className="w-20 sm:w-28 h-2.5 bg-black/60 overflow-hidden">
            <div
              className="h-full bg-[#d9534f]"
              style={{ width: `${(hud.axisTickets / hud.maxTickets) * 100}%` }}
            />
          </div>
          <span className="font-mono-num text-sm font-semibold text-[#ff7c76]">
            {hud.axisTickets}
          </span>
        </div>

        {/* Flags A-E Strip (Ground modes) OR Air Strike Ground Targets Badge */}
        {airMode ? (
          hud.mode === 'airstrike' && (
            <div className="hud-panel px-3 py-0.5 text-[10.5px] font-mono-num font-semibold tracking-wider text-[#f2b844]">
              GROUND TARGETS: {hud.groundTargetsAlive}
            </div>
          )
        ) : (
          <div className="flex items-center gap-1.5">
            {hud.flags.map((f) => {
              const bg =
                f.owner === 'allies'
                  ? 'bg-[#4a90d9] text-white border-[#a8d0ff]'
                  : f.owner === 'axis'
                    ? 'bg-[#d9534f] text-white border-[#ffb4b2]'
                    : 'bg-[#2a2e29]/90 text-[#e0dcd0] border-[#d4c6a2]/35';
              return (
                <div
                  key={f.id}
                  className={`w-6 h-6 flex items-center justify-center font-display font-bold text-sm border ${bg}`}
                >
                  {f.id}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Top-Left: Circular Air Radar (Air modes) OR Square Minimap (Ground modes) + Collapsible Controls */}
      <div className="fixed top-2.5 left-2.5 flex flex-col gap-1.5">
        <div className={`${airMode ? 'rounded-full p-0.5' : 'hud-panel p-1'} hidden sm:block`}>
          <canvas
            ref={minimapRef}
            width={airMode ? 126 : 116}
            height={airMode ? 126 : 116}
            className={`block pointer-events-none ${airMode ? 'w-[126px] h-[126px] rounded-full' : 'w-[116px] h-[116px]'}`}
          />
        </div>
        <div className="hud-panel pointer-events-auto w-fit max-w-[200px]">
          <button
            type="button"
            onClick={() => setControlsOpen((v) => !v)}
            aria-expanded={controlsOpen}
            className="px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[#e8e3d5] hover:bg-[#232a22] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>{airMode ? 'Flight Controls' : 'Map Controls'}</span>
            <span>{controlsOpen ? '▾' : '▸'}</span>
          </button>
          {controlsOpen && (
            <div className="px-2.5 pb-2 pt-1 text-[11px] leading-relaxed text-[#cfc9b8] border-t border-[#d4c6a2]/15">
              {airMode ? (
                <>
                  <div><strong className="text-[#f0ead6]">WASD / Mouse</strong> Steer · <strong className="text-[#f0ead6]">Shift</strong> Boost</div>
                  <div><strong className="text-[#f0ead6]">LMB</strong> Wing MGs · <strong className="text-[#f0ead6]">Space/G</strong> Ordnance</div>
                  <div><strong className="text-[#f0ead6]">V</strong> Camera View · <strong className="text-[#f0ead6]">Ctrl</strong> Slow</div>
                  <div><strong className="text-[#f0ead6]">Esc</strong> Pause · <strong className="text-[#f0ead6]">M</strong> Mute</div>
                </>
              ) : (
                <>
                  <div><strong className="text-[#f0ead6]">WASD</strong> Move · <strong className="text-[#f0ead6]">Shift</strong> Sprint</div>
                  <div><strong className="text-[#f0ead6]">C</strong> Stance · <strong className="text-[#f0ead6]">Space</strong> Jump</div>
                  <div><strong className="text-[#f0ead6]">LMB</strong> Fire · <strong className="text-[#f0ead6]">RMB/Q</strong> Zoom</div>
                  <div><strong className="text-[#f0ead6]">R</strong> Reload · <strong className="text-[#f0ead6]">G</strong> Bomb</div>
                  <div><strong className="text-[#f0ead6]">1/2/3</strong> Weapons{hud.mode === 'tank' ? ' · F Tank · V View' : ''}</div>
                  <div><strong className="text-[#f0ead6]">Esc</strong> Pause · <strong className="text-[#f0ead6]">M</strong> Mute</div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Top-Right: Utility Icon Buttons + Subtle Environment Readout + Kill Feed */}
      <div className="fixed top-2.5 right-2.5 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <div className="hidden md:flex items-center gap-1.5 hud-panel h-8 px-2.5 text-[10px] font-mono-num uppercase tracking-wider text-[#e8e3d5]">
            {hud.customMapName && (
              <span className="text-[#f0cf7b] max-w-[120px] truncate">{hud.customMapName} ·</span>
            )}
            <span>{hud.timeOfDay}</span>
          </div>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            className="hud-panel w-8 h-8 flex items-center justify-center text-[#ebe7da] hover:bg-[#232a22] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              {muted ? (
                <path d="M23 9l-6 6M17 9l6 6" />
              ) : (
                <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
              )}
            </svg>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            aria-label="Open Settings"
            className="hud-panel w-8 h-8 flex items-center justify-center text-[#ebe7da] hover:bg-[#232a22] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" />
            </svg>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Game"
            className="hud-panel w-8 h-8 flex items-center justify-center text-[#ebe7da] hover:bg-[#232a22] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
              <rect x="6" y="4" width="4" height="16" />
              <rect x="14" y="4" width="4" height="16" />
            </svg>
          </button>
        </div>

        {/* Kill Feed */}
        <div className="flex flex-col items-end gap-1 max-w-[230px]">
          {hud.killFeed.map((entry) => (
            <div
              key={entry.id}
              className="px-2 py-0.5 text-[11px] hud-text-shadow flex items-center gap-1.5 bg-black/45 whitespace-nowrap"
            >
              <span className={entry.killerTeam === 'allies' ? 'text-[#7ab7ff] font-semibold' : 'text-[#ff837c] font-semibold'}>
                {entry.killer}
              </span>
              <span className="text-[#c5c0b0] text-[10px]">{entry.weapon}</span>
              <span className={entry.victimTeam === 'allies' ? 'text-[#7ab7ff]' : 'text-[#ff837c]'}>
                {entry.victim}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom-Left: HP Bar & Stance (desktop/non-overlapping) */}
      <div className="fixed bottom-3 left-3 hidden sm:flex flex-col gap-1.5">
        <div className="hud-panel px-3 py-2 min-w-[210px]">
          <div className="flex items-baseline justify-between mb-1">
            <span className="font-mono-num text-2xl font-bold leading-none text-[#f4f1e6]">
              {hud.hp}
            </span>
            <span className="text-[11px] font-semibold tracking-wider text-[#cfc9b6]">
              {hud.inPlane ? 'AIRFRAME' : hud.inTank ? 'TANK ARMOR' : stanceInfo.label} · /{hud.maxHp}
            </span>
          </div>
          <div className="w-full h-2.5 bg-black/60 relative overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#d4a843]/70"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0"
              style={{
                width: `${hpPct}%`,
                backgroundColor: hpPct > 45 ? '#7ea358' : hpPct > 22 ? '#d4a843' : '#d9534f',
              }}
            />
          </div>
        </div>
        {hud.inPlane && (
          <div className="hud-panel px-2.5 py-1.5 text-[11px] text-[#e5e0d1] flex items-center gap-3 pointer-events-auto">
            <div className="flex flex-col leading-tight font-mono-num">
              <span className="text-[#f4f1e6] font-bold">{hud.planeSpeed} KT</span>
              <span className="text-[9.5px] text-[#a9a493]">ALT {hud.planeAltitude}m</span>
            </div>
            <div className="h-6 w-px bg-[#d4c6a2]/20" />
            <div className="flex flex-col leading-tight">
              <span className="text-[9.5px] text-[#a9a493]">THR {Math.round(hud.planeThrottle * 100)}%</span>
              <button
                type="button"
                onClick={onCyclePlaneView}
                className="text-[#f0cf7b] hover:underline cursor-pointer uppercase font-semibold text-[10.5px] text-left"
              >
                [V] {hud.planeViewMode}
              </button>
            </div>
          </div>
        )}
        {hud.inTank && (
          <div className="hud-panel px-2.5 py-1.5 text-[11px] text-[#e5e0d1] flex items-center gap-2.5 pointer-events-auto">
            <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0 -rotate-90">
              <circle cx="16" cy="16" r="12" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="3" />
              <circle
                cx="16"
                cy="16"
                r="12"
                fill="none"
                stroke={hud.tankShellReady >= 1 ? '#7ea358' : '#d4a843'}
                strokeWidth="3"
                strokeDasharray={2 * Math.PI * 12}
                strokeDashoffset={2 * Math.PI * 12 * (1 - hud.tankShellReady)}
              />
            </svg>
            <div className="flex flex-col leading-tight">
              <span className="font-mono-num text-[11px] font-semibold">
                75mm {hud.tankShellReady >= 1 ? 'RDY' : `${Math.round(hud.tankShellReady * 100)}%`}
              </span>
              <div className="flex items-center gap-2 text-[10px]">
                <button
                  type="button"
                  onClick={onCycleTankView}
                  className="text-[#f0cf7b] hover:underline cursor-pointer uppercase font-semibold"
                >
                  [V] {hud.tankViewMode}
                </button>
                <button
                  type="button"
                  onClick={onToggleTank}
                  className="text-[#cfc9b6] hover:underline cursor-pointer"
                >
                  [F] Exit
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Right: Ammo, Reload, Grenades, Ordnance & Weapon Slots */}
      <div className="fixed bottom-3 right-3 hidden sm:flex flex-col items-end gap-1.5">
        {hud.inPlane ? (
          <div className="hud-panel px-3 py-2 flex items-center gap-3 pointer-events-auto">
            <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0 -rotate-90">
              <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="3" />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke={hud.planeOrdnance > 0 ? '#7ea358' : '#d4a843'}
                strokeWidth="3"
                strokeDasharray={2 * Math.PI * 14}
                strokeDashoffset={2 * Math.PI * 14 * (1 - hud.planeOrdnanceReady)}
              />
            </svg>
            <div className="text-right">
              <div className="text-[11px] text-[#cfc9b6] font-medium whitespace-nowrap">
                {hud.activeWeaponName}
              </div>
              <div className="font-mono-num leading-none">
                <span className="text-xl font-bold text-[#f4f1e6]">
                  {hud.planeOrdnance}/{hud.planeMaxOrdnance}
                </span>
                <span className="text-[11px] text-[#d4a843] ml-1.5">
                  {hud.selectedAircraft === 'attacker' ? 'RKTS' : 'BOMBS'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onTriggerOrdnance}
              className="px-2.5 py-1 text-[10.5px] font-semibold border border-[#d4a843]/60 bg-[#2a3326] text-[#f5e39e] hover:bg-[#364131] cursor-pointer uppercase"
            >
              [SPC] Drop
            </button>
          </div>
        ) : (
          <div className="hud-panel px-3 py-2 flex items-center gap-4">
            <div className="text-right">
              <div className="text-[11px] text-[#cfc9b6] font-medium whitespace-nowrap">
                {hud.activeWeaponName}
              </div>
              {hud.inTank ? (
                <div className="font-mono-num text-xl font-bold text-[#f4f1e6]">
                  {hud.tankShellReady >= 1 ? 'READY' : `${Math.round(hud.tankShellReady * 100)}%`}
                </div>
              ) : hud.isReloading ? (
                <div className="text-sm font-semibold text-[#d4a843]">
                  RELOADING {Math.round(hud.reloadProgress * 100)}%
                </div>
              ) : (
                <div className="font-mono-num leading-none">
                  <span className="text-2xl font-bold text-[#f4f1e6]">{hud.ammoInMag}</span>
                  <span className="text-sm text-[#a8a393]"> / {hud.reserveAmmo}</span>
                </div>
              )}
            </div>
            <div className="h-9 w-px bg-[#d4c6a2]/20" />
            <div className="text-center">
              <div className="text-[10px] text-[#cfc9b6] tracking-wider">BOMB</div>
              <div className="font-mono-num text-xl font-bold text-[#d4a843] leading-none">
                {hud.grenades}
              </div>
            </div>
          </div>
        )}

        {!hud.inTank && !hud.inPlane && (
          <div className="flex items-center gap-1 pointer-events-auto">
            {(['primary', 'secondary', ...(hud.hasBazooka ? ['bazooka'] : [])] as WeaponSlotKind[]).map(
              (slot, idx) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => onSwitchSlot(slot)}
                  className={`px-2 py-1 text-[10px] font-semibold border cursor-pointer uppercase ${
                    hud.activeSlot === slot
                      ? 'bg-[#d4a843] text-[#141814] border-[#f0cf7b]'
                      : 'hud-panel text-[#d1ccc0] hover:bg-[#232a22]'
                  }`}
                >
                  {idx + 1} {slot === 'primary' ? 'Main' : slot === 'secondary' ? 'Pistol' : 'Bazooka'}
                </button>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
};
