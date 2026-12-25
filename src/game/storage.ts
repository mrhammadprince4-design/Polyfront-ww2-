import { CustomMapData, EditorObject, EditorObjectType, MapId, MAP_ORDER, TimeOfDay } from './types';

const MAPS_STORAGE_KEY = 'front44_custom_maps_v1';
const DRAFT_STORAGE_KEY = 'front44_editor_draft_v1';

const VALID_OBJECT_TYPES = new Set<EditorObjectType>([
  'flag-a',
  'flag-b',
  'flag-c',
  'flag-d',
  'flag-e',
  'hq-allies',
  'hq-axis',
  'tank-allies',
  'tank-axis',
  'bunker',
  'house',
  'sandbag',
  'trench',
  'crate',
  'tree',
]);

const VALID_TIMES = new Set<TimeOfDay>(['dawn', 'noon', 'afternoon', 'dusk']);

export function validateCustomMapData(raw: unknown): CustomMapData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<CustomMapData>;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null;
  const baseMapId: MapId = MAP_ORDER.includes(obj.baseMapId as MapId)
    ? (obj.baseMapId as MapId)
    : 'green-valley';
  const timeOfDay: TimeOfDay = VALID_TIMES.has(obj.timeOfDay as TimeOfDay)
    ? (obj.timeOfDay as TimeOfDay)
    : 'noon';

  const objects: EditorObject[] = [];
  if (Array.isArray(obj.objects)) {
    for (const item of obj.objects) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Partial<EditorObject>;
      if (!VALID_OBJECT_TYPES.has(e.type as EditorObjectType)) continue;
      if (typeof e.x !== 'number' || !Number.isFinite(e.x)) continue;
      if (typeof e.z !== 'number' || !Number.isFinite(e.z)) continue;
      objects.push({
        id: typeof e.id === 'string' && e.id ? e.id : `obj_${Math.random().toString(36).slice(2, 9)}`,
        type: e.type as EditorObjectType,
        x: Math.max(-280, Math.min(280, e.x)),
        z: Math.max(-280, Math.min(280, e.z)),
        rotY: typeof e.rotY === 'number' && Number.isFinite(e.rotY) ? e.rotY : 0,
      });
    }
  }

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : `map_${Date.now().toString(36)}`,
    name: obj.name.trim().slice(0, 36),
    baseMapId,
    timeOfDay,
    objects,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
  };
}

export function loadCustomMaps(): CustomMapData[] {
  try {
    const raw = localStorage.getItem(MAPS_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map(validateCustomMapData).filter((m): m is CustomMapData => m !== null);
  } catch {
    return [];
  }
}

export function saveCustomMap(map: CustomMapData): CustomMapData[] {
  const clean = validateCustomMapData({ ...map, updatedAt: Date.now() });
  if (!clean) return loadCustomMaps();
  const existing = loadCustomMaps().filter((m) => m.id !== clean.id);
  const next = [clean, ...existing].slice(0, 24);
  try {
    localStorage.setItem(MAPS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

export function deleteCustomMap(id: string): CustomMapData[] {
  const next = loadCustomMaps().filter((m) => m.id !== id);
  try {
    localStorage.setItem(MAPS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function saveEditorDraft(draft: CustomMapData): void {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore
  }
}

export function loadEditorDraft(): CustomMapData | null {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    return validateCustomMapData(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function exportMapJson(map: CustomMapData): string {
  return JSON.stringify(map, null, 2);
}

export function importMapJson(jsonText: string): CustomMapData | null {
  try {
    return validateCustomMapData(JSON.parse(jsonText));
  } catch {
    return null;
  }
}
