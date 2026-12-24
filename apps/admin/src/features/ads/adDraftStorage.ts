import { AdCampaignSchema, type AdCampaign } from '@wcambios/domain';
import type { PreparedImageAsset } from '../settings/imagePrep.ts';

const ADS_DRAFT_STORAGE_KEY = 'wcambios_ads_editor_draft_v1';
const DB_NAME = 'wcambios-ads-draft-db';
const DB_VERSION = 1;
const ASSET_STORE = 'pending_assets';

export interface PersistedAdDraft {
  editingId: string | null;
  draft: AdCampaign;
  expandedMobile?: boolean;
  savedAt: number;
}

interface StoredPendingBlobRecord {
  layerId: string;
  blob: Blob;
  sizeKb: number;
  width: number;
  height: number;
}

export function hasMeaningfulAdDraft(draft: AdCampaign, editingId: string | null): boolean {
  if (editingId !== null) return true;
  if (draft.title.trim().length > 0) return true;
  if (draft.layers.length > 0) return true;
  if (draft.bgColor.toUpperCase() !== '#06154F') return true;
  if (draft.format !== '1:1') return true;
  return false;
}

export function saveAdDraftSnapshot(payload: PersistedAdDraft): void {
  if (typeof window === 'undefined') return;
  try {
    if (!hasMeaningfulAdDraft(payload.draft, payload.editingId)) {
      window.localStorage.removeItem(ADS_DRAFT_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(ADS_DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignorar cuota excedida o almacenamiento bloqueado
  }
}

export function loadAdDraftSnapshot(): PersistedAdDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ADS_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsedJson = JSON.parse(raw) as Partial<PersistedAdDraft>;
    const parsedCampaign = AdCampaignSchema.safeParse(parsedJson?.draft);
    if (!parsedCampaign.success) return null;
    return {
      editingId: typeof parsedJson.editingId === 'string' ? parsedJson.editingId : null,
      draft: parsedCampaign.data,
      expandedMobile: typeof parsedJson.expandedMobile === 'boolean' ? parsedJson.expandedMobile : undefined,
      savedAt: typeof parsedJson.savedAt === 'number' ? parsedJson.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function openDraftAssetDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(ASSET_STORE)) {
          db.createObjectStore(ASSET_STORE, { keyPath: 'layerId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePendingDraftAsset(layerId: string, asset: PreparedImageAsset): Promise<void> {
  const db = await openDraftAssetDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(ASSET_STORE, 'readwrite');
      const record: StoredPendingBlobRecord = {
        layerId,
        blob: asset.blob,
        sizeKb: asset.sizeKb,
        width: asset.width,
        height: asset.height,
      };
      tx.objectStore(ASSET_STORE).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadPendingDraftAssets(): Promise<Record<string, PreparedImageAsset>> {
  const db = await openDraftAssetDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(ASSET_STORE, 'readonly');
      const req = tx.objectStore(ASSET_STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result || []) as StoredPendingBlobRecord[];
        const map: Record<string, PreparedImageAsset> = {};
        for (const item of list) {
          if (item?.layerId && item.blob instanceof Blob) {
            map[item.layerId] = {
              blob: item.blob,
              previewUrl: URL.createObjectURL(item.blob),
              sizeKb: item.sizeKb || Math.max(1, Math.round(item.blob.size / 1024)),
              width: item.width || 1080,
              height: item.height || 1080,
            };
          }
        }
        db.close();
        resolve(map);
      };
      req.onerror = () => {
        db.close();
        resolve({});
      };
    } catch {
      db.close();
      resolve({});
    }
  });
}

export async function clearAdDraftStorage(): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ADS_DRAFT_STORAGE_KEY);
    } catch {
      // ignorar
    }
  }
  const db = await openDraftAssetDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(ASSET_STORE, 'readwrite');
      tx.objectStore(ASSET_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
