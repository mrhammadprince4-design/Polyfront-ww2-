import { useCallback, useEffect, useRef, useState } from 'react';
import { DeployMenu } from './components/DeployMenu';
import { GameHud } from './components/GameHud';
import { MapEditor } from './components/MapEditor';
import { MatchModal } from './components/MatchModal';
import { MobileControls } from './components/MobileControls';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { GameEngine } from './game/engine';
import {
  deleteCustomMap,
  loadCustomMaps,
  loadEditorDraft,
  saveCustomMap,
  saveEditorDraft,
} from './game/storage';
import {
  AircraftId,
  CustomMapData,
  DEFAULT_SETTINGS,
  EditorObjectType,
  GameMode,
  GameSettings,
  HudSnapshot,
  MAP_ORDER,
  MapId,
  MAPS,
  TimeOfDay,
  WeaponClass,
  WeaponId,
  WeaponSlotKind,
} from './game/types';

const SETTINGS_STORAGE_KEY = 'front44_settings_v1';

function loadSavedSettings(): GameSettings {
  try {
    const isTouch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, showTouchControls: isTouch };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      showTouchControls: isTouch,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function createDefaultDraft(baseMapId: MapId): CustomMapData {
  const cfg = MAPS[baseMapId];
  return {
    id: `map_${Date.now().toString(36)}`,
    name: `Custom ${cfg.name}`,
    baseMapId,
    timeOfDay: cfg.defaultTimeOfDay,
    objects: [
      { id: 'hq_al', type: 'hq-allies', x: cfg.alliedHQ.x, z: cfg.alliedHQ.z, rotY: Math.PI / 2 },
      { id: 'hq_ax', type: 'hq-axis', x: cfg.axisHQ.x, z: cfg.axisHQ.z, rotY: -Math.PI / 2 },
      ...cfg.flags.map((f) => ({
        id: `fl_${f.id.toLowerCase()}`,
        type: `flag-${f.id.toLowerCase()}` as EditorObjectType,
        x: f.x,
        z: f.z,
        rotY: 0,
      })),
    ],
    updatedAt: Date.now(),
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [settings, setSettings] = useState<GameSettings>(() => loadSavedSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customMaps, setCustomMaps] = useState<CustomMapData[]>(() => loadCustomMaps());
  const [editorDraft, setEditorDraft] = useState<CustomMapData | null>(null);

  // Mount Three.js engine exactly once inside isolated container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new GameEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.updateSettings(loadSavedSettings());
    engine.setEditorDraftChangeCallback((draft) => {
      setEditorDraft(draft);
      saveEditorDraft(draft);
    });

    // Support ?map=<id>&mode=tank|dogfight|airstrike&autostart=1 to jump directly into active gameplay
    const params = new URLSearchParams(window.location.search);
    const qMap = params.get('map') as MapId | null;
    const qMode = params.get('mode');
    const validMap: MapId = qMap && MAP_ORDER.includes(qMap) ? qMap : 'green-valley';
    if (qMode === 'tank' || qMode === 'dogfight' || qMode === 'airstrike') {
      engine.setModeAndMap(qMode, validMap);
    } else if (qMap && MAP_ORDER.includes(qMap)) {
      engine.setModeAndMap('simple', validMap);
    }
    if (params.get('autostart') === '1') {
      engine.startQuickMatch(true);
    }

    return () => {
      engine.setEditorDraftChangeCallback(null);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSettingsChange = useCallback((partial: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateSettings(next);
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleSelectMode = useCallback(
    (mode: GameMode) => {
      if (!engineRef.current) return;
      engineRef.current.setModeAndMap(mode, hud?.mapId ?? 'green-valley');
    },
    [hud?.mapId],
  );

  const handleSelectMap = useCallback(
    (mapId: MapId) => {
      if (!engineRef.current) return;
      engineRef.current.setModeAndMap(hud?.mode ?? 'simple', mapId);
    },
    [hud?.mode],
  );

  const handleStart = useCallback(() => {
    engineRef.current?.openDeployScreen();
  }, []);

  const handleOpenEditor = useCallback(() => {
    const existingDraft = loadEditorDraft();
    const draft = existingDraft ?? createDefaultDraft(hud?.mapId ?? 'green-valley');
    setEditorDraft(draft);
    engineRef.current?.enterEditor(draft);
  }, [hud?.mapId]);

  const handleEditCustomMap = useCallback((map: CustomMapData) => {
    const clone: CustomMapData = {
      ...map,
      objects: map.objects.map((o) => ({ ...o })),
    };
    setEditorDraft(clone);
    saveEditorDraft(clone);
    engineRef.current?.enterEditor(clone);
  }, []);

  const handlePlayCustomMap = useCallback(
    (map: CustomMapData) => {
      engineRef.current?.loadCustomMap(map, hud?.mode ?? 'simple');
    },
    [hud?.mode],
  );

  const handleDeleteCustomMap = useCallback((id: string) => {
    setCustomMaps(deleteCustomMap(id));
  }, []);

  const handleSaveEditorDraft = useCallback(() => {
    const current = engineRef.current?.getEditorDraft() ?? editorDraft;
    if (!current) return;
    const savedList = saveCustomMap(current);
    setCustomMaps(savedList);
    saveEditorDraft(current);
  }, [editorDraft]);

  const handlePlayEditorDraft = useCallback(() => {
    const current = engineRef.current?.getEditorDraft() ?? editorDraft;
    if (!current) return;
    const savedList = saveCustomMap(current);
    setCustomMaps(savedList);
    engineRef.current?.exitEditor();
    engineRef.current?.loadCustomMap(current, hud?.mode ?? 'simple');
  }, [editorDraft, hud?.mode]);

  const handleImportEditorMap = useCallback((imported: CustomMapData) => {
    setEditorDraft(imported);
    saveEditorDraft(imported);
    engineRef.current?.enterEditor(imported);
  }, []);

  const handleEditorMeta = useCallback((baseMapId: MapId, timeOfDay: TimeOfDay, name: string) => {
    engineRef.current?.setEditorDraftMeta(baseMapId, timeOfDay, name);
  }, []);

  const handleLoadout = useCallback((cls: WeaponClass, variant?: WeaponId) => {
    engineRef.current?.setLoadout(cls, variant);
  }, []);

  const handleSpawn = useCallback((spawn: 'HQ' | 'A' | 'B' | 'C' | 'D' | 'E') => {
    engineRef.current?.setSpawnPoint(spawn);
  }, []);

  const handleDeploy = useCallback(() => {
    engineRef.current?.deployPlayer(true);
  }, []);

  const handleSwitchSlot = useCallback((slot: WeaponSlotKind) => {
    engineRef.current?.switchSlot(slot);
  }, []);

  const handleCycleTankView = useCallback(() => {
    engineRef.current?.cycleTankView();
  }, []);

  const handleSelectAircraft = useCallback((id: AircraftId) => {
    engineRef.current?.setAircraft(id);
  }, []);

  const handleCyclePlaneView = useCallback(() => {
    engineRef.current?.cyclePlaneView();
  }, []);

  const handleTriggerOrdnance = useCallback(() => {
    engineRef.current?.triggerPlaneOrdnance();
  }, []);

  const handleBoostHeld = useCallback((held: boolean) => {
    engineRef.current?.setTouchBoost(held);
  }, []);

  const phase = hud?.phase ?? 'title';

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#141814]">
      {/* Isolated WebGL canvas container — React state never recreates it */}
      <div ref={mountRef} data-testid="game-viewport" className="fixed inset-0 w-full h-full" />

      {/* Title Screen */}
      {hud && phase === 'title' && (
        <TitleScreen
          mode={hud.mode}
          mapId={hud.mapId}
          customMaps={customMaps}
          onSelectMode={handleSelectMode}
          onSelectMap={handleSelectMap}
          onStart={handleStart}
          onOpenEditor={handleOpenEditor}
          onPlayCustomMap={handlePlayCustomMap}
          onEditCustomMap={handleEditCustomMap}
          onDeleteCustomMap={handleDeleteCustomMap}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* 3D Map Editor */}
      {hud && phase === 'editor' && editorDraft && (
        <MapEditor
          draft={editorDraft}
          selectedId={hud.editorSelectedId}
          objectCount={hud.editorObjectCount}
          onToolChange={(tool) => engineRef.current?.setEditorTool(tool)}
          onMetaChange={handleEditorMeta}
          onRotateSelected={(rad) => engineRef.current?.rotateSelectedEditorObject(rad)}
          onDeleteSelected={() => engineRef.current?.deleteSelectedEditorObject()}
          onZoom={(delta) => engineRef.current?.zoomEditor(delta)}
          onSave={handleSaveEditorDraft}
          onImport={handleImportEditorMap}
          onPlay={handlePlayEditorDraft}
          onExit={() => engineRef.current?.exitEditor()}
        />
      )}

      {/* Single-Choice Deploy / Respawn Screen */}
      {hud && phase === 'deploy' && (
        <DeployMenu
          hud={hud}
          mode={hud.mode}
          onSelectLoadout={handleLoadout}
          onSelectAircraft={handleSelectAircraft}
          onSelectSpawn={handleSpawn}
          onDeploy={handleDeploy}
          onBackToTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud && phase === 'playing' && (
        <>
          <GameHud
            hud={hud}
            muted={settings.muted}
            onToggleMute={() => handleSettingsChange({ muted: !settings.muted })}
            onPause={() => engineRef.current?.pauseGame()}
            onOpenSettings={() => setSettingsOpen(true)}
            onSwitchSlot={handleSwitchSlot}
            onToggleTank={() => engineRef.current?.toggleTankEntry()}
            onCycleTankView={handleCycleTankView}
            onCyclePlaneView={handleCyclePlaneView}
            onTriggerOrdnance={handleTriggerOrdnance}
          />
          <MobileControls
            hud={hud}
            visible={settings.showTouchControls}
            onMove={(dx, dy) => engineRef.current?.setTouchMove(dx, dy)}
            onLook={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
            onFireHeld={(held) => engineRef.current?.setTouchFire(held)}
            onToggleAds={() => engineRef.current?.toggleAds()}
            onJump={() => engineRef.current?.triggerJump()}
            onToggleStance={() => engineRef.current?.toggleStance()}
            onReload={() => engineRef.current?.triggerReload()}
            onGrenade={() => engineRef.current?.triggerGrenade()}
            onCycleTankView={handleCycleTankView}
            onCyclePlaneView={handleCyclePlaneView}
            onOrdnance={handleTriggerOrdnance}
            onBoostHeld={handleBoostHeld}
          />
        </>
      )}

      {/* Pause & End-of-Match Modals */}
      {hud && (phase === 'paused' || phase === 'gameover') && (
        <MatchModal
          variant={phase}
          stats={hud.matchStats}
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => engineRef.current?.restartMatch()}
          onOpenSettings={() => setSettingsOpen(true)}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}
