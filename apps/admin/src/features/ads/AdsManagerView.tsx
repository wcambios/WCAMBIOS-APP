import type { AdCampaign, AdCampaignFormat, CreativeLayer } from '@wcambios/domain';
import {
  AD_ZOOM_CONTAINER_CLASS,
  Button,
  ConfirmModal,
  IconButton,
  Input,
  LoadingOverlay,
  Modal,
  SectionCard,
  UnifiedAdPreview,
  resolveAdAssetUrl,
  useToast,
} from '@wcambios/ui';
import { ArrowLeft, FilePlus2, Layers, LayoutTemplate, LockKeyhole, Megaphone, RotateCcw, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PinModal } from '../../components/PinModal.tsx';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { API_BASE, adminApi } from '../../services/adminApi.ts';
import { CreativeLayerStudio } from '../canvas-editor/CreativeLayerStudio.tsx';
import { useAdminDynamicContext } from '../canvas-editor/useAdminDynamicContext.ts';
import { useDesignHistory } from '../canvas-editor/useDesignHistory.ts';
import type { PreparedImageAsset } from '../settings/imagePrep.ts';
import { AdCampaignCard } from './AdCampaignCard.tsx';
import {
  clearAdDraftStorage,
  loadAdDraftSnapshot,
  loadPendingDraftAssets,
  saveAdDraftSnapshot,
  savePendingDraftAsset,
  type PersistedAdDraft,
} from './adDraftStorage.ts';

function createBlankCampaign(sortOrder: number): AdCampaign {
  return {
    id: `ad-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: '',
    format: '1:1',
    bgColor: '#06154F',
    grid: { vertical: 3, horizontal: 3 },
    layers: [],
    showAdmin: true,
    showClient: true,
    sortOrder,
    renderUpdatedAt: 0,
    renderSizeBytes: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

const FORMAT_OPTIONS: Array<{ value: AdCampaignFormat; label: string }> = [
  { value: '1:1', label: '1:1' },
  { value: '16:9', label: '16:9' },
  { value: '9:16', label: '9:16' },
];

type AdsPinAction =
  | { type: 'save' }
  | { type: 'restore-defaults' }
  | { type: 'delete'; campaign: AdCampaign }
  | null;

interface AdsManagerViewProps {
  onBack?: () => void;
}

/**
 * Gestor de Publicidad:
 * - En PC abre por defecto en modal pantalla completa de 3 columnas (Izq: título + capas; Centro: lienzo; Der: controles).
 * - Botón Expandir / Contraer en la fila del Título para ocultar/mostrar cabecera y barra inferior.
 * - Botón "Ver Creadas" junto a "Guardar Publicidad" para abrir el modal con Publicidades Creadas en tamaño estándar.
 */
export function AdsManagerView({ onBack }: AdsManagerViewProps) {
  const { adCampaigns, setAdCampaigns } = useAdminData();
  const dynamicContext = useAdminDynamicContext();
  const { showToast } = useToast();

  const initialDesktop = typeof window !== 'undefined' ? window.innerWidth >= 768 : false;
  const restoredSnapshotRef = useRef<PersistedAdDraft | null | undefined>(undefined);
  if (restoredSnapshotRef.current === undefined) {
    restoredSnapshotRef.current = loadAdDraftSnapshot();
  }
  const initialRestored = restoredSnapshotRef.current;

  const [isDesktop, setIsDesktop] = useState(initialDesktop);
  const [expanded, setExpanded] = useState(() =>
    initialDesktop ? true : Boolean(initialRestored?.expandedMobile),
  );
  const [editingId, setEditingId] = useState<string | null>(() => initialRestored?.editingId ?? null);
  const draftHistory = useDesignHistory<AdCampaign>(
    initialRestored?.draft ?? createBlankCampaign(adCampaigns.length),
  );
  const draft = draftHistory.value;
  const setDraft = draftHistory.commit;
  const [pendingAssets, setPendingAssets] = useState<Record<string, PreparedImageAsset>>({});
  const [createdModalOpen, setCreatedModalOpen] = useState(false);
  const [zoomPreview, setZoomPreview] = useState<AdCampaign | null>(null);
  const [confirmState, setConfirmState] = useState<AdsPinAction>(null);
  const [pinState, setPinState] = useState<AdsPinAction>(null);
  const [busy, setBusy] = useState(false);

  const latestDraftMetaRef = useRef({ draft, editingId, expanded, isDesktop });
  latestDraftMetaRef.current = { draft, editingId, expanded, isDesktop };

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Recupera archivos locales pendientes desde IndexedDB al volver a montar el Gestor
  useEffect(() => {
    if (!restoredSnapshotRef.current) return;
    let alive = true;
    void loadPendingDraftAssets().then((assets) => {
      if (!alive || Object.keys(assets).length === 0) return;
      setPendingAssets(assets);
    });
    showToast('Borrador recuperado automáticamente', 'info');
    return () => {
      alive = false;
    };
  }, [showToast]);

  // Autoguardado continuo (debounce + cambio de visibilidad PWA en móvil / cierre de pestaña)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveAdDraftSnapshot({
        editingId,
        draft,
        expandedMobile: !isDesktop ? expanded : false,
        savedAt: Date.now(),
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [draft, editingId, expanded, isDesktop]);

  useEffect(() => {
    const flushDraft = () => {
      const curr = latestDraftMetaRef.current;
      saveAdDraftSnapshot({
        editingId: curr.editingId,
        draft: curr.draft,
        expandedMobile: !curr.isDesktop ? curr.expanded : false,
        savedAt: Date.now(),
      });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushDraft();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flushDraft);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flushDraft);
    };
  }, []);

  const clearPendingAssets = () => {
    Object.values(pendingAssets).forEach((a) => URL.revokeObjectURL(a.previewUrl));
    setPendingAssets({});
  };

  const resetToNew = (notify = false) => {
    clearPendingAssets();
    void clearAdDraftStorage();
    setEditingId(null);
    draftHistory.reset(createBlankCampaign(adCampaigns.length));
    if (notify) {
      showToast('Lienzo limpio para nueva publicidad', 'info');
    }
  };

  // Atajos de teclado globales Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z cuando no se escribe en un campo ni hay modal abierto
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (typeof document !== 'undefined' && document.querySelector('[aria-modal="true"]')) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (draftHistory.canUndo) {
          e.preventDefault();
          draftHistory.undo();
        }
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        if (draftHistory.canRedo) {
          e.preventDefault();
          draftHistory.redo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [draftHistory]);

  const resolveLayerImageUrl = (assetKey: string, updatedAt: number, layerId?: string): string => {
    if (layerId && pendingAssets[layerId]?.previewUrl) {
      return pendingAssets[layerId].previewUrl;
    }
    return resolveAdAssetUrl(API_BASE, assetKey, updatedAt);
  };

  const handleLoadIntoEditor = (camp: AdCampaign) => {
    clearPendingAssets();
    void clearAdDraftStorage();
    setEditingId(camp.id);
    draftHistory.reset({
      ...camp,
      grid: { ...camp.grid },
      layers: camp.layers.map((l) => ({ ...l })),
    });
    setCreatedModalOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`Editando "${camp.title}" en el constructor`, 'info');
  };

  const handleToggleVisibility = async (camp: AdCampaign, field: 'showAdmin' | 'showClient', val: boolean) => {
    setBusy(true);
    try {
      const res = await adminApi.toggleAdVisibility(camp.id, { [field]: val });
      setAdCampaigns(res.campaigns);
      showToast('Visibilidad actualizada', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo actualizar visibilidad', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async (camp: AdCampaign) => {
    setBusy(true);
    try {
      const res = await adminApi.duplicateAdCampaign(camp.id);
      setAdCampaigns(res.campaigns);
      const duplicated = res.campaigns.find((c) => c.id === res.duplicatedId);
      showToast(`"${duplicated?.title || `${camp.title} (Copia)`}" creada correctamente`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo duplicar la publicidad', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveOrder = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= adCampaigns.length) return;
    const nextList = [...adCampaigns];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(target, 0, moved);
    setBusy(true);
    try {
      const res = await adminApi.reorderAdCampaigns(nextList.map((c) => c.id));
      setAdCampaigns(res.campaigns);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo reordenar', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePinConfirm = async (pin: string) => {
    if (!pinState) return;
    setBusy(true);
    try {
      if (pinState.type === 'delete') {
        const res = await adminApi.deleteAdCampaign(pinState.campaign.id, pin);
        setAdCampaigns(res.campaigns);
        if (editingId === pinState.campaign.id) resetToNew();
        showToast('Publicidad eliminada permanentemente', 'success');
        setPinState(null);
        return;
      }

      if (pinState.type === 'restore-defaults') {
        const res = await adminApi.restoreDefaultAds(pin);
        setAdCampaigns(res.campaigns);
        showToast('6 publicidades nativas restauradas en el Gestor', 'success');
        setPinState(null);
        return;
      }

      const uploadedMap: Record<string, { assetKey: string; updatedAt: number }> = {};
      for (const layer of draft.layers) {
        if (layer.type !== 'image') continue;
        const pending = pendingAssets[layer.id];
        if (!pending) continue;
        const safeSuffix = layer.id.replace(/[^a-zA-Z0-9_-]/g, '');
        const assetKey =
          layer.assetKey && !layer.assetKey.startsWith('/')
            ? layer.assetKey
            : `ad-${draft.id.slice(-8)}-${safeSuffix}`;
        const savedAsset = await adminApi.uploadAdAsset(assetKey, pending.blob, pin);
        uploadedMap[layer.id] = { assetKey, updatedAt: savedAsset.updatedAt };
      }

      const finalLayers: CreativeLayer[] = draft.layers.map((l) =>
        l.type === 'image' && uploadedMap[l.id]
          ? { ...l, assetKey: uploadedMap[l.id].assetKey, updatedAt: uploadedMap[l.id].updatedAt }
          : l,
      );

      const payload: AdCampaign = {
        ...draft,
        title: draft.title.trim(),
        layers: finalLayers,
        updatedAt: Date.now(),
      };
      const res = await adminApi.saveAdCampaign(payload, pin);
      setAdCampaigns(res.campaigns);
      resetToNew();
      showToast('Publicidad guardada y publicada correctamente', 'success');
      setPinState(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando publicidad', 'error');
    } finally {
      setBusy(false);
    }
  };

  const requestSave = () => {
    if (!draft.title.trim()) {
      showToast('Escribe un título para identificar la publicidad', 'error');
      return;
    }
    if (draft.layers.length === 0) {
      showToast('Agrega al menos una imagen o texto al lienzo', 'error');
      return;
    }
    setConfirmState({ type: 'save' });
  };

  // Botón Expandir / Contraer pantalla con los 2 SVGs exactos solicitados
  const expandSvg = !expanded ? (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" className="h-3.5 w-3.5 fill-current">
      <path d="M160-80v-80h640v80H160Zm320-120L320-360l56-56 64 62v-252l-64 62-56-56 160-160 160 160-56 56-64-62v252l64-62 56 56-160 160ZM160-800v-80h640v80H160Z" />
    </svg>
  ) : (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" className="h-3.5 w-3.5 fill-current">
      <path d="M160-400v-80h640v80H160Zm0-120v-80h640v80H160ZM440-80v-128l-64 64-56-56 160-160 160 160-56 56-64-62v126h-80Zm40-560L320-800l56-56 64 64v-128h80v128l64-64 56 56-160 160Z" />
    </svg>
  );

  const expandCollapseBtn = (
    <IconButton
      variant="accentSoft"
      size="sm"
      title={expanded ? 'Contraer' : 'Expandir'}
      aria-label={expanded ? 'Contraer pantalla' : 'Expandir pantalla'}
      onClick={() => setExpanded((v) => !v)}
      className="shrink-0"
    >
      {expandSvg}
    </IconButton>
  );

  const expandCollapseToolbarBtn = (
    <button
      type="button"
      title={expanded ? 'Contraer' : 'Expandir'}
      aria-label={expanded ? 'Contraer pantalla' : 'Expandir pantalla'}
      onClick={() => setExpanded((v) => !v)}
      className="inline-flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded border border-accent-subtle bg-accent-soft text-accent shadow-btn transition hover:opacity-80 active:scale-95"
    >
      {expandSvg}
    </button>
  );

  const historyActions = {
    canUndo: draftHistory.canUndo,
    canRedo: draftHistory.canRedo,
    onUndo: draftHistory.undo,
    onRedo: draftHistory.redo,
  };

  const headerActionButtons = (
    <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end sm:gap-1.5">
      {onBack && (
        <Button variant="secondary" onClick={onBack} className="min-h-[32px] px-2 text-xs">
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Volver</span>
        </Button>
      )}
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => resetToNew(true)}
        title="Limpiar lienzo para crear publicidad desde cero"
        className={`min-h-[32px] px-2 text-xs ${onBack ? '' : 'col-span-2 sm:col-span-1'}`}
      >
        <FilePlus2 className="h-3.5 w-3.5 shrink-0 text-accent" />
        <span className="truncate">Nuevo</span>
      </Button>
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => setCreatedModalOpen(true)}
        className="min-h-[32px] px-2 text-xs"
      >
        <Layers className="h-3.5 w-3.5 shrink-0 text-accent" />
        <span className="truncate">Ver Creadas ({adCampaigns.length})</span>
      </Button>
      <Button
        disabled={busy}
        onClick={requestSave}
        className="min-h-[32px] px-2 text-xs"
      >
        <Save className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{editingId ? 'Actualizar' : 'Guardar Publicidad'}</span>
        <LockKeyhole className="hidden h-3 w-3 shrink-0 opacity-80 sm:inline" />
      </Button>
    </div>
  );

  const titleAndActionsBlock = (
    <div className="border-b border-subtle pb-2">
      <div className="flex items-center justify-between gap-1.5">
        <div className="min-w-0 flex-1">
          <Input
            value={draft.title}
            onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
            onClear={() => setDraft((prev) => ({ ...prev, title: '' }))}
            placeholder="Título de la publicidad..."
            className="text-xs font-bold"
          />
        </div>
        {isDesktop && expandCollapseBtn}
      </div>
    </div>
  );

  const formatSelectorBlock = (
    <div className="space-y-1">
      <div className="flex items-center gap-1 text-[10px] font-bold text-muted uppercase">
        <LayoutTemplate className="h-3 w-3 text-accent" />
        <span>Formato</span>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-md border border-subtle bg-input p-1">
        {FORMAT_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setDraft((prev) => ({ ...prev, format: opt.value }), { immediate: true })}
            className={`min-h-[28px] cursor-pointer rounded px-1.5 text-[11px] font-bold transition ${
              draft.format === opt.value ? 'selected-subtle shadow-btn hover:opacity-85' : 'text-muted hover:text-primary'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );

  // Cuando Ver Creadas está abierto, mostramos el marco estándar (cabecera/footer visibles) debajo del Modal
  const showFullscreenPortal = expanded && !createdModalOpen;
  const useThreeColumns = isDesktop && expanded;
  const hideMobileExpandedHeader = showFullscreenPortal && !useThreeColumns;

  const editorCard = (
    <SectionCard
      title="Gestor de Publicidad"
      icon={<Megaphone className="h-4 w-4 shrink-0 text-accent" />}
      subtitle="Construye banners y flyers con tasas, dólares y notas dinámicas en tiempo real."
      actionsAlign="end"
      actions={headerActionButtons}
      hideHeader={hideMobileExpandedHeader}
      scrollableBody={!showFullscreenPortal}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      bodyClassName={
        showFullscreenPortal
          ? 'flex min-h-0 flex-1 flex-col overflow-hidden p-[5px] sm:p-2.5'
          : 'space-y-2.5'
      }
    >
      {useThreeColumns ? (
        <CreativeLayerStudio
          layoutMode="three-column"
          format={draft.format}
          bgColor={draft.bgColor}
          grid={draft.grid}
          layers={draft.layers}
          dynamicContext={dynamicContext}
          leftHeaderSlot={titleAndActionsBlock}
          rightHeaderSlot={formatSelectorBlock}
          historyActions={historyActions}
          resolveImageUrl={resolveLayerImageUrl}
          onChangeBgColor={(bgColor) => setDraft((prev) => ({ ...prev, bgColor }), { immediate: true })}
          onChangeGrid={(grid) => setDraft((prev) => ({ ...prev, grid }), { immediate: true })}
          onChangeLayers={(layers) =>
            setDraft(
              (prev) => ({ ...prev, layers }),
              { immediate: layers.length !== draft.layers.length },
            )
          }
          onStageLocalAsset={(layerId, asset) => {
            void savePendingDraftAsset(layerId, asset);
            setPendingAssets((prev) => {
              if (prev[layerId]?.previewUrl) URL.revokeObjectURL(prev[layerId].previewUrl);
              return { ...prev, [layerId]: asset };
            });
          }}
        />
      ) : (
        <div
          className={
            hideMobileExpandedHeader ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'space-y-2.5'
          }
        >
          {!hideMobileExpandedHeader && titleAndActionsBlock}
          {!hideMobileExpandedHeader && formatSelectorBlock}
          <CreativeLayerStudio
            layoutMode="stacked"
            stackedFixedViewport={hideMobileExpandedHeader}
            expandToggleSlot={!isDesktop ? expandCollapseToolbarBtn : undefined}
            historyActions={historyActions}
            format={draft.format}
            bgColor={draft.bgColor}
            grid={draft.grid}
            layers={draft.layers}
            dynamicContext={dynamicContext}
            resolveImageUrl={resolveLayerImageUrl}
            onChangeBgColor={(bgColor) => setDraft((prev) => ({ ...prev, bgColor }), { immediate: true })}
            onChangeGrid={(grid) => setDraft((prev) => ({ ...prev, grid }), { immediate: true })}
            onChangeLayers={(layers) =>
              setDraft(
                (prev) => ({ ...prev, layers }),
                { immediate: layers.length !== draft.layers.length },
              )
            }
            onStageLocalAsset={(layerId, asset) => {
              void savePendingDraftAsset(layerId, asset);
              setPendingAssets((prev) => {
                if (prev[layerId]?.previewUrl) URL.revokeObjectURL(prev[layerId].previewUrl);
                return { ...prev, [layerId]: asset };
              });
            }}
          />
        </div>
      )}
    </SectionCard>
  );

  const constructorContent =
    showFullscreenPortal && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-app p-[5px] sm:p-2">
            {editorCard}
          </div>,
          document.body,
        )
      : editorCard;

  return (
    <div
      className={
        !showFullscreenPortal
          ? 'flex h-[calc(100dvh-55px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col sm:h-[calc(100dvh-73px)]'
          : 'space-y-2.5'
      }
    >
      {constructorContent}

      {/* Modal "Ver Creadas": estilo Matriz (10px arriba/abajo PC, fullscreen móvil, sin footer) */}
      <Modal
        open={createdModalOpen}
        onClose={() => setCreatedModalOpen(false)}
        fullScreenMobile
        desktopInset
        compactHeader
        icon={<Layers className="h-4 w-4 shrink-0 text-accent" />}
        title={`Publicidades Creadas (${adCampaigns.length})`}
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <span>Usa ↑/↓ para ordenar, activa Mostrar Admin/Cliente o presiona Editar para cargar al lienzo.</span>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setConfirmState({ type: 'restore-defaults' })}
              className="min-h-[30px] px-2 text-[11px]"
            >
              <RotateCcw className="h-3 w-3 text-accent" />
              <span>Restaurar 6 Nativas</span>
            </Button>
          </div>

          {adCampaigns.length === 0 ? (
            <div className="rounded border border-dashed border-subtle p-5 text-center text-xs text-muted">
              Aún no hay publicidades guardadas.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {adCampaigns.map((camp, idx) => (
                <AdCampaignCard
                  key={camp.id}
                  campaign={camp}
                  index={idx}
                  total={adCampaigns.length}
                  dynamicContext={dynamicContext}
                  busy={busy}
                  onMove={(delta) => void handleMoveOrder(idx, delta)}
                  onToggleVisibility={(field, val) => void handleToggleVisibility(camp, field, val)}
                  onZoom={() => setZoomPreview(camp)}
                  onEdit={() => handleLoadIntoEditor(camp)}
                  onDuplicate={() => void handleDuplicate(camp)}
                  onDelete={() => setConfirmState({ type: 'delete', campaign: camp })}
                />
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal + Ampliar desde Publicidades Creadas (10px arriba/abajo PC sin scroll vertical) */}
      <Modal
        open={zoomPreview !== null}
        onClose={() => setZoomPreview(null)}
        fullScreenMobile
        desktopInset
        compactHeader
        icon={<Megaphone className="h-4 w-4 shrink-0 text-accent" />}
        title={zoomPreview?.title || 'Vista Previa'}
        maxWidthClass="max-w-3xl"
        bodyClassName="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2 sm:p-3"
      >
        {zoomPreview && (
          <div className={AD_ZOOM_CONTAINER_CLASS[zoomPreview.format]}>
            <UnifiedAdPreview
              campaign={zoomPreview}
              dynamicContext={dynamicContext}
              apiBase={API_BASE}
              className="rounded-md border border-subtle"
            />
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={confirmState !== null}
        title={
          confirmState?.type === 'delete'
            ? 'Eliminar Publicidad'
            : confirmState?.type === 'restore-defaults'
              ? 'Restaurar 6 Nativas'
              : 'Guardar Publicidad en KV'
        }
        description={
          confirmState?.type === 'delete'
            ? `¿Seguro que deseas eliminar "${confirmState.campaign.title}"? Se borrarán también sus imágenes y desaparecerá de Admin y Cliente.`
            : confirmState?.type === 'restore-defaults'
              ? 'Se restaurarán las 6 publicidades nativas editables conservando cualquier diseño adicional personalizado.'
              : `¿Confirmas guardar "${draft.title}" y publicarla según la visibilidad configurada?`
        }
        confirmLabel="Confirmar con PIN"
        variant={confirmState?.type === 'delete' ? 'danger' : 'primary'}
        onClose={() => setConfirmState(null)}
        onConfirm={() => {
          const next = confirmState;
          setConfirmState(null);
          setPinState(next);
        }}
      />

      <LoadingOverlay
        open={busy && pinState === null}
        label="Actualizando publicidades..."
      />

      <PinModal
        open={pinState !== null}
        onClose={() => {
          if (!busy) setPinState(null);
        }}
        loading={busy}
        loadingLabel={
          pinState?.type === 'delete'
            ? 'Eliminando publicidad y sus recursos en KV...'
            : pinState?.type === 'restore-defaults'
              ? 'Restaurando las 6 publicidades nativas...'
              : 'Subiendo imágenes y guardando publicidad en KV...'
        }
        icon={<Megaphone className="h-4 w-4 shrink-0 text-accent" />}
        title={
          pinState?.type === 'delete'
            ? 'PIN para Eliminar Publicidad'
            : pinState?.type === 'restore-defaults'
              ? 'PIN para Restaurar 6 Nativas'
              : 'PIN para Guardar Publicidad'
        }
        description="Ingresa el PIN general de 6 dígitos para confirmar la operación."
        onConfirm={handlePinConfirm}
      />
    </div>
  );
}
