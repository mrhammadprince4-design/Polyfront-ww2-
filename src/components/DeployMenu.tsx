import React from 'react';
import { isAirMode } from '../game/flight';
import {
  AIRCRAFT_ORDER,
  AIRCRAFT_SPECS,
  AircraftId,
  GameMode,
  HudSnapshot,
  LOADOUT_CLASSES,
  MAPS,
  WeaponClass,
  WeaponId,
  WEAPONS,
} from '../game/types';

interface DeployMenuProps {
  hud: HudSnapshot;
  mode: GameMode;
  onSelectLoadout: (cls: WeaponClass, variant?: WeaponId) => void;
  onSelectAircraft: (id: AircraftId) => void;
  onSelectSpawn: (spawn: 'HQ' | 'A' | 'B' | 'C' | 'D' | 'E') => void;
  onDeploy: () => void;
  onBackToTitle: () => void;
}

export const DeployMenu: React.FC<DeployMenuProps> = ({
  hud,
  mode,
  onSelectLoadout,
  onSelectAircraft,
  onSelectSpawn,
  onDeploy,
  onBackToTitle,
}) => {
  const mapCfg = MAPS[hud.mapId];
  const airMode = isAirMode(mode);

  if (airMode) {
    const activeSpec = AIRCRAFT_SPECS[hud.selectedAircraft];
    const cdSec = hud.aircraftCooldowns[hud.selectedAircraft] ?? 0;
    const planeLocked = cdSec > 0;

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/55">
        <div className="hud-panel-solid w-full max-w-4xl max-h-[94vh] overflow-y-auto p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-[#d4c6a2]/20 pb-3">
            <div>
              <h2 className="font-display font-bold text-3xl leading-none tracking-wide text-[#f4f1e6]">
                {mode === 'dogfight' ? 'Dogfight' : 'Air Strike'} · {mapCfg.name}
              </h2>
              <p className="text-xs text-[#b7b2a2] mt-1">
                {mode === 'airstrike'
                  ? `Air vs Air + ${hud.groundTargetsAlive} Enemy Ground Targets (Tanks, Bunkers, AA Flak)`
                  : 'Pure Aerial Combat · Shoot down enemy fighters to drain tickets'}
                {' · '}
                Allies {hud.alliedTickets} — Axis {hud.axisTickets}
              </p>
            </div>
            <button
              type="button"
              onClick={onBackToTitle}
              className="px-3 py-1.5 text-xs font-medium text-[#cfc9b8] hover:text-white border border-[#d4c6a2]/25 hover:bg-[#232a22] cursor-pointer whitespace-nowrap"
            >
              Change Map
            </button>
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-[#cfc9b6]">
              Choose Aircraft Squadron
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {AIRCRAFT_ORDER.map((id) => {
                const spec = AIRCRAFT_SPECS[id];
                const selected = id === hud.selectedAircraft;
                const cd = hud.aircraftCooldowns[id] ?? 0;
                const ordLabel =
                  spec.ordnanceKind === 'rocket'
                    ? `${spec.ordnanceCount} Wing Rockets`
                    : spec.ordnanceKind === 'heavy-bomb'
                      ? `${spec.ordnanceCount} Heavy Bombs`
                      : `${spec.ordnanceCount} Light Bombs`;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectAircraft(id)}
                    className={`p-3.5 text-left border transition-colors cursor-pointer flex flex-col gap-2 ${
                      selected
                        ? 'bg-[#2a3426] border-[#d4a843] text-[#f5f2e6]'
                        : 'bg-[#191e19] border-[#d4c6a2]/18 text-[#d1ccc0] hover:bg-[#222921]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display font-bold text-2xl leading-none tracking-wide">
                          {spec.name}
                        </div>
                        <div className="text-[11px] text-[#d4a843] mt-1 font-medium">
                          {spec.alliedName} <span className="text-[#8e9085]">vs {spec.axisName}</span>
                        </div>
                      </div>
                      {cd > 0 && (
                        <span className="font-mono-num text-xs font-bold px-2 py-0.5 bg-[#3a201f] border border-[#d9534f]/60 text-[#ff9b95]">
                          {Math.ceil(cd)}s
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#bcb7a6] leading-snug">{spec.summary}</p>
                    <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-white/10 font-mono-num text-[10.5px]">
                      <div>
                        <div className="text-[#8c8f84]">HP</div>
                        <div className="text-[#f4f1e6] font-bold">{spec.maxHp}</div>
                      </div>
                      <div>
                        <div className="text-[#8c8f84]">SPEED</div>
                        <div className="text-[#f4f1e6] font-bold">{Math.round(spec.cruiseSpeed * 3.1)}</div>
                      </div>
                      <div>
                        <div className="text-[#8c8f84]">GUNS</div>
                        <div className="text-[#f4f1e6] font-bold">{spec.mgCount}×</div>
                      </div>
                    </div>
                    <div className="text-[11px] text-[#e5d9b5] font-medium">
                      {ordLabel}
                      {spec.hasDiveSiren ? ' · Dive Siren' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3 bg-[#171e17] border border-[#d4c6a2]/20 text-xs text-[#cfc9b6] flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="text-[#f4f1e6]">Airborne Launch Ready</strong> · Allied West Sector ({activeSpec.alliedName})
            </div>
            <div className="text-[11px] text-[#aaa595]">
              WASD/Mouse Steer · Shift Boost · LMB MG · Space/G Bomb-Rocket · V View
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#d4c6a2]/20">
            <div className="font-mono-num text-xs text-[#b9b4a3]">
              K/D {hud.playerKills}/{hud.playerDeaths} · Score {hud.playerScore}
            </div>
            <button
              type="button"
              disabled={planeLocked}
              onClick={onDeploy}
              className={`px-8 py-3 font-display font-bold text-2xl tracking-wider uppercase border transition-colors whitespace-nowrap ${
                planeLocked
                  ? 'bg-[#3b3d38] border-[#555850] text-[#9b9e95] cursor-not-allowed'
                  : 'bg-[#d4a843] hover:bg-[#e1b752] border-[#f2d079] text-[#141814] cursor-pointer'
              }`}
            >
              {planeLocked ? `Ready in ${Math.ceil(cdSec)}s` : 'Launch Aircraft'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const visibleClasses = LOADOUT_CLASSES.filter((c) => !c.isTank || mode === 'tank');
  const activeClass =
    visibleClasses.find((c) => c.id === hud.selectedClass) ?? visibleClasses[0];
  const tankLocked = activeClass.isTank && hud.tankCooldown > 0;

  // Map coordinates (-300..300) -> SVG (0..220)
  const toSvg = (x: number, z: number) => ({
    sx: ((x + 300) / 600) * 220,
    sy: ((z + 300) / 600) * 220,
  });

  const hqPos = toSvg(mapCfg.alliedHQ.x, mapCfg.alliedHQ.z);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-black/55">
      <div className="hud-panel-solid w-full max-w-4xl max-h-[94vh] overflow-y-auto p-4 sm:p-6 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d4c6a2]/20 pb-3">
          <div>
            <h2 className="font-display font-bold text-3xl leading-none tracking-wide text-[#f4f1e6]">
              Deploy · {mapCfg.name}
            </h2>
            <p className="text-xs text-[#b7b2a2] mt-1">
              {mode === 'tank' ? 'Tank Battle (750 HP tanks · 15s respawn)' : 'Simple Battle (Infantry Conquest · 200 HP)'}
              {' · '}
              Allies {hud.alliedTickets} — Axis {hud.axisTickets}
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToTitle}
            className="px-3 py-1.5 text-xs font-medium text-[#cfc9b8] hover:text-white border border-[#d4c6a2]/25 hover:bg-[#232a22] cursor-pointer whitespace-nowrap"
          >
            Change Map
          </button>
        </div>

        {/* Two-column Deploy Grid */}
        <div className="grid grid-cols-1 md:grid-cols-[1.35fr_1fr] gap-5">
          {/* Left: Class & WW2 Gun Variant */}
          <div className="flex flex-col gap-3">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-[#cfc9b6]">
              1. Choose Class
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {visibleClasses.map((cls) => {
                const selected = cls.id === activeClass.id;
                const cd = cls.isTank && hud.tankCooldown > 0;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => onSelectLoadout(cls.id)}
                    className={`p-2.5 text-left border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#2a3426] border-[#d4a843] text-[#f5f2e6]'
                        : 'bg-[#191e19] border-[#d4c6a2]/18 text-[#d1ccc0] hover:bg-[#222921]'
                    }`}
                  >
                    <div className="font-display font-bold text-lg leading-tight flex items-center justify-between">
                      <span>{cls.label}</span>
                      {cd && (
                        <span className="font-mono-num text-xs text-[#e07a5f]">
                          {Math.ceil(hud.tankCooldown)}s
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#aca797] mt-0.5 leading-snug">
                      {cls.summary}
                    </div>
                  </button>
                );
              })}
            </div>

            {!activeClass.isTank && (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-widest text-[#cfc9b6] mt-1">
                  2. Select Weapon Variant
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {activeClass.variants.map((wId) => {
                    const spec = WEAPONS[wId];
                    const selected = wId === hud.selectedVariant;
                    return (
                      <button
                        key={wId}
                        type="button"
                        onClick={() => onSelectLoadout(activeClass.id, wId)}
                        className={`p-2.5 text-left border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#d4a843] border-[#f0cf7b] text-[#141814]'
                            : 'bg-[#191e19] border-[#d4c6a2]/18 text-[#d9d4c6] hover:bg-[#222921]'
                        }`}
                      >
                        <div className="font-display font-bold text-lg leading-tight whitespace-nowrap">
                          {spec.name}
                        </div>
                        <div className={`text-[11px] mt-0.5 ${selected ? 'text-[#282518]' : 'text-[#a8a393]'}`}>
                          {spec.roleHint}
                        </div>
                        <div className={`font-mono-num text-[10px] mt-1.5 flex gap-2 ${selected ? 'text-[#1c1b12]' : 'text-[#bdb8a7]'}`}>
                          <span>DMG {spec.damage}</span>
                          <span>MAG {spec.magSize}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs text-[#b7b2a2]">
                  Included: Colt M1911 sidearm · 3 Frag Bombs
                  {activeClass.hasBazooka ? ' · M1 Bazooka anti-tank launcher' : ''}
                </div>
              </>
            )}

            {activeClass.isTank && (
              <div className="p-3 bg-[#1b221a] border border-[#d4c6a2]/20 text-xs text-[#d6d2c4] leading-relaxed">
                Drive an Allied Sherman tank with 750 HP, rotating turret, 75mm main cannon (LMB), coaxial MG (Space), and 3 views (V: Outside / Inside / Barrel Scope).
                {hud.tankCooldown > 0
                  ? ` Next tank ready in ${Math.ceil(hud.tankCooldown)}s — deploy as infantry or wait for respawn.`
                  : ' Ready to roll out from Allied HQ.'}
              </div>
            )}
          </div>

          {/* Right: Interactive Spawn Map */}
          <div className="flex flex-col gap-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-[#cfc9b6]">
              3. Spawn Location
            </div>
            <div className="bg-[#121612] border border-[#d4c6a2]/20 p-2 flex justify-center">
              <svg viewBox="0 0 220 220" className="w-full max-w-[230px] aspect-square">
                <rect width="220" height="220" fill={mapCfg.swatchHex} fillOpacity="0.28" />
                <line x1="0" y1="110" x2="220" y2="110" stroke="#ffffff" strokeOpacity="0.08" />
                <line x1="110" y1="0" x2="110" y2="220" stroke="#ffffff" strokeOpacity="0.08" />
                {/* Allied HQ */}
                <g
                  onClick={() => onSelectSpawn('HQ')}
                  className="cursor-pointer"
                >
                  <circle
                    cx={hqPos.sx}
                    cy={hqPos.sy}
                    r={hud.selectedSpawn === 'HQ' ? 12 : 9}
                    fill="#4a90d9"
                    stroke={hud.selectedSpawn === 'HQ' ? '#f5f2e6' : '#141814'}
                    strokeWidth="2"
                  />
                  <text
                    x={hqPos.sx}
                    y={hqPos.sy + 3.5}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="8.5"
                    fontWeight="700"
                  >
                    HQ
                  </text>
                </g>
                {/* Flags A-E */}
                {hud.flags.map((f) => {
                  const p = toSvg(f.x, f.z);
                  const owned = f.owner === 'allies';
                  const sel = hud.selectedSpawn === f.id;
                  const fill =
                    f.owner === 'allies' ? '#4a90d9' : f.owner === 'axis' ? '#d9534f' : '#b7b2a2';
                  return (
                    <g
                      key={f.id}
                      onClick={() => {
                        if (owned) onSelectSpawn(f.id);
                      }}
                      className={owned ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}
                    >
                      <circle
                        cx={p.sx}
                        cy={p.sy}
                        r={sel ? 12 : 9}
                        fill={fill}
                        stroke={sel ? '#d4a843' : '#141814'}
                        strokeWidth={sel ? 2.5 : 1.5}
                      />
                      <text
                        x={p.sx}
                        y={p.sy + 3.5}
                        textAnchor="middle"
                        fill="#111511"
                        fontSize="9.5"
                        fontWeight="700"
                      >
                        {f.id}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Accessible spawn buttons */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onSelectSpawn('HQ')}
                className={`py-1.5 text-xs font-semibold border cursor-pointer ${
                  hud.selectedSpawn === 'HQ'
                    ? 'bg-[#4a90d9] border-[#cfe5ff] text-white'
                    : 'bg-[#191e19] border-[#d4c6a2]/18 text-[#d1ccc0]'
                }`}
              >
                HQ Base
              </button>
              {hud.flags.map((f) => {
                const owned = f.owner === 'allies';
                const sel = hud.selectedSpawn === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => onSelectSpawn(f.id)}
                    className={`py-1.5 text-xs font-semibold border ${
                      sel
                        ? 'bg-[#4a90d9] border-[#cfe5ff] text-white cursor-pointer'
                        : owned
                          ? 'bg-[#191e19] border-[#d4c6a2]/22 text-[#e0dcd0] hover:bg-[#242c24] cursor-pointer'
                          : 'bg-[#161816] border-white/10 text-[#686a66] cursor-not-allowed'
                    }`}
                  >
                    Flag {f.id}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Deploy Action */}
        <div className="flex items-center justify-between pt-2 border-t border-[#d4c6a2]/20">
          <div className="font-mono-num text-xs text-[#b9b4a3]">
            K/D {hud.playerKills}/{hud.playerDeaths} · Captures {hud.playerCaptures} · Score {hud.playerScore}
          </div>
          <button
            type="button"
            disabled={tankLocked}
            onClick={onDeploy}
            className={`px-8 py-3 font-display font-bold text-2xl tracking-wider uppercase border transition-colors whitespace-nowrap ${
              tankLocked
                ? 'bg-[#3b3d38] border-[#555850] text-[#9b9e95] cursor-not-allowed'
                : 'bg-[#d4a843] hover:bg-[#e1b752] border-[#f2d079] text-[#141814] cursor-pointer'
            }`}
          >
            {tankLocked ? `Tank Ready in ${Math.ceil(hud.tankCooldown)}s` : 'Deploy'}
          </button>
        </div>
      </div>
    </div>
  );
};
