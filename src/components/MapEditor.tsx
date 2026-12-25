import React, { useRef, useState } from 'react';
import { exportMapJson, importMapJson } from '../game/storage';
import {
  CustomMapData,
  EditorObjectType,
  MAP_ORDER,
  MAPS,
  MapId,
  TimeOfDay,
} from '../game/types';

interface MapEditorProps {
  draft: CustomMapData;
  selectedId: string | null;
  objectCount: number;
  onToolChange: (tool: EditorObjectType | 'select') => void;
  onMetaChange: (baseMapId: MapId, timeOfDay: TimeOfDay, name: string) => void;
  onRotateSelected: (deltaRad: number) => void;
  onDeleteSelected: () => void;
  onZoom: (delta: number) => void;
  onSave: () => void;
  onImport: (map: CustomMapData) => void;
  onPlay: () => void;
  onExit: () => void;
}

const TOOL_GROUPS: Array<{
  label: string;
  items: Array<{ id: EditorObjectType | 'select'; short: string }>;
}> = [
  {
    label: 'Mode',
    items: [{ id: 'select', short: 'Select' }],
  },
  {
    label: 'Flags',
    items: [
      { id: 'flag-a', short: 'A' },
      { id: 'flag-b', short: 'B' },
      { id: 'flag-c', short: 'C' },
      { id: 'flag-d', short: 'D' },
      { id: 'flag-e', short: 'E' },
    ],
  },
  {
    label: 'Spawns',
    items: [
      { id: 'hq-allies', short: 'Allied HQ' },
      { id: 'hq-axis', short: 'Axis HQ' },
      { id: 'tank-allies', short: 'Sherman' },
      { id: 'tank-axis', short: 'Tiger' },
    ],
  },
  {
    label: 'Props',
    items: [
      { id: 'bunker', short: 'Bunker' },
      { id: 'house', short: 'House' },
      { id: 'sandbag', short: 'Sandbag' },
      { id: 'trench', short: 'Trench' },
      { id: 'crate', short: 'Crate' },
      { id: 'tree', short: 'Tree' },
    ],
  },
];

const TIME_OPTIONS: Array<{ id: TimeOfDay; label: string }> = [
  { id: 'dawn', label: 'Dawn' },
  { id: 'noon', label: 'Noon' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'dusk', label: 'Dusk' },
];

export const MapEditor: React.FC<MapEditorProps> = ({
  draft,
  selectedId,
  objectCount,
  onToolChange,
  onMetaChange,
  onRotateSelected,
  onDeleteSelected,
  onZoom,
  onSave,
  onImport,
  onPlay,
  onExit,
}) => {
  const [activeTool, setActiveTool] = useState<EditorObjectType | 'select'>('select');
  const [notice, setNotice] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? '' : curr));
    }, 2400);
  };

  const handleSelectTool = (tool: EditorObjectType | 'select') => {
    setActiveTool(tool);
    onToolChange(tool);
  };

  const handleExport = () => {
    const json = exportMapJson(draft);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = draft.name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-') || 'custom-map';
    a.download = `${safeName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('JSON exported');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = importMapJson(String(reader.result ?? ''));
      if (!parsed) {
        showNotice('Invalid map JSON');
        return;
      }
      onImport(parsed);
      showNotice(`Imported "${parsed.name}"`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none flex flex-col justify-between p-2.5 sm:p-3">
      {/* Top Floating Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
        <div className="hud-panel flex flex-wrap items-center gap-2 px-2.5 py-1.5">
          <button
            type="button"
            onClick={onExit}
            className="px-2.5 py-1 text-xs font-semibold text-[#e6e1d3] border border-[#d4c6a2]/30 hover:bg-[#2a3228] cursor-pointer"
          >
            Exit
          </button>

          <input
            type="text"
            aria-label="Custom Map Name"
            value={draft.name}
            maxLength={36}
            onChange={(e) => onMetaChange(draft.baseMapId, draft.timeOfDay, e.target.value)}
            placeholder="Map name"
            className="bg-[#141914] border border-[#d4c6a2]/25 px-2 py-1 text-xs text-[#f4f1e6] w-36 sm:w-44 focus:outline-none focus:border-[#d4a843]"
          />

          <select
            aria-label="Base Map Theme"
            value={draft.baseMapId}
            onChange={(e) => onMetaChange(e.target.value as MapId, draft.timeOfDay, draft.name)}
            className="bg-[#141914] border border-[#d4c6a2]/25 px-2 py-1 text-xs text-[#f4f1e6] cursor-pointer focus:outline-none focus:border-[#d4a843]"
          >
            {MAP_ORDER.map((id) => (
              <option key={id} value={id}>
                {MAPS[id].name}
              </option>
            ))}
          </select>

          <select
            aria-label="Time of Day"
            value={draft.timeOfDay}
            onChange={(e) => onMetaChange(draft.baseMapId, e.target.value as TimeOfDay, draft.name)}
            className="bg-[#141914] border border-[#d4c6a2]/25 px-2 py-1 text-xs text-[#f4f1e6] cursor-pointer focus:outline-none focus:border-[#d4a843]"
          >
            {TIME_OPTIONS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <span className="text-[11px] text-[#b8b3a3] font-mono-num">
            {notice || `${objectCount} objects · Auto-saved`}
          </span>
        </div>

        <div className="hud-panel flex items-center gap-1.5 px-2 py-1.5">
          <button
            type="button"
            onClick={() => {
              onSave();
              showNotice('Map saved');
            }}
            className="px-2.5 py-1 text-xs font-semibold text-[#f4f1e6] border border-[#d4c6a2]/30 hover:bg-[#2a3228] cursor-pointer"
          >
            Save
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="px-2.5 py-1 text-xs font-semibold text-[#dfdacf] border border-[#d4c6a2]/25 hover:bg-[#2a3228] cursor-pointer"
          >
            Export
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1 text-xs font-semibold text-[#dfdacf] border border-[#d4c6a2]/25 hover:bg-[#2a3228] cursor-pointer"
          >
            Import
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={onPlay}
            className="px-3 py-1 text-xs font-bold uppercase tracking-wider bg-[#d4a843] text-[#141814] border border-[#f0cf7b] hover:bg-[#e1b752] cursor-pointer"
          >
            Play Map
          </button>
        </div>
      </div>

      {/* Bottom Floating Tool Palette */}
      <div className="flex flex-col gap-1.5 items-center pointer-events-none">
        {/* Contextual Actions Row */}
        <div className="flex items-center gap-1.5 pointer-events-auto hud-panel px-2.5 py-1">
          <span className="text-[10px] text-[#c7c2b2] mr-1 hidden sm:inline">
            Drag/WASD Pan · Scroll Zoom · Q/E Rotate · Del Remove
          </span>
          <button
            type="button"
            onClick={() => onZoom(-22)}
            aria-label="Zoom In"
            className="px-2 py-0.5 text-xs font-mono-num text-[#f4f1e6] border border-[#d4c6a2]/25 hover:bg-[#2a3228] cursor-pointer"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => onZoom(22)}
            aria-label="Zoom Out"
            className="px-2 py-0.5 text-xs font-mono-num text-[#f4f1e6] border border-[#d4c6a2]/25 hover:bg-[#2a3228] cursor-pointer"
          >
            −
          </button>
          {selectedId && (
            <>
              <div className="h-4 w-px bg-[#d4c6a2]/25 mx-0.5" />
              <button
                type="button"
                onClick={() => onRotateSelected(-Math.PI / 8)}
                className="px-2 py-0.5 text-[11px] font-semibold text-[#f5e3a3] border border-[#d4a843]/50 hover:bg-[#2a3228] cursor-pointer"
              >
                ↺ Rot
              </button>
              <button
                type="button"
                onClick={() => onRotateSelected(Math.PI / 8)}
                className="px-2 py-0.5 text-[11px] font-semibold text-[#f5e3a3] border border-[#d4a843]/50 hover:bg-[#2a3228] cursor-pointer"
              >
                ↻ Rot
              </button>
              <button
                type="button"
                onClick={onDeleteSelected}
                className="px-2 py-0.5 text-[11px] font-semibold text-[#ff9b95] border border-[#d9534f]/60 hover:bg-[#3a201f] cursor-pointer"
              >
                Delete
              </button>
            </>
          )}
        </div>

        {/* Palette Strip */}
        <div className="hud-panel pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-2.5 py-1.5 max-w-full">
          {TOOL_GROUPS.map((group, gIdx) => (
            <React.Fragment key={group.label}>
              {gIdx > 0 && <div className="h-5 w-px bg-[#d4c6a2]/20 hidden md:block" />}
              <div className="flex items-center gap-1 flex-wrap justify-center">
                {group.items.map((item) => {
                  const active = activeTool === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTool(item.id)}
                      className={`px-2 py-1 text-[11px] font-semibold border cursor-pointer whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[#d4a843] text-[#141814] border-[#f0cf7b]'
                          : 'bg-[#191f19] text-[#dfdacf] border-[#d4c6a2]/20 hover:bg-[#262e25]'
                      }`}
                    >
                      {item.short}
                    </button>
                  );
                })}
              </div>
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
};
