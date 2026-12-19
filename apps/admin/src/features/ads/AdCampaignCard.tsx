import type { AdCampaign, DynamicAdsContext } from '@wcambios/domain';
import {
  DeleteIconButton,
  DuplicateIconButton,
  DynamicLayerCanvasPreview,
  EditIconButton,
  MoveDownButton,
  MoveUpButton,
  SubCard,
  resolveAdAssetUrl,
} from '@wcambios/ui';
import { Monitor, Smartphone, ZoomIn } from 'lucide-react';
import { API_BASE } from '../../services/adminApi.ts';

interface AdCampaignCardProps {
  campaign: AdCampaign;
  index: number;
  total: number;
  dynamicContext: DynamicAdsContext;
  busy: boolean;
  onMove: (delta: -1 | 1) => void;
  onToggleVisibility: (target: 'showAdmin' | 'showClient', value: boolean) => void;
  onZoom: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const FORMAT_LABELS: Record<AdCampaign['format'], string> = {
  '1:1': 'Flyer 1:1',
  '16:9': 'Banner 16:9',
  '9:16': 'Historia 9:16',
};

/** Tarjeta de publicidad creada con flechas ↑/↓ de orden, Mostrar Admin/Cliente, + Ampliar, Editar y Eliminar. */
export function AdCampaignCard({
  campaign,
  index,
  total,
  dynamicContext,
  busy,
  onMove,
  onToggleVisibility,
  onZoom,
  onEdit,
  onDuplicate,
  onDelete,
}: AdCampaignCardProps) {
  return (
    <SubCard
      headerLeft={
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="flex shrink-0 items-center gap-0.5">
            <MoveUpButton disabled={busy || index === 0} onClick={() => onMove(-1)} title="Subir orden" />
            <MoveDownButton disabled={busy || index === total - 1} onClick={() => onMove(1)} title="Bajar orden" />
          </div>
          <span className="truncate text-xs font-extrabold text-primary">{campaign.title}</span>
          <span className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent">
            {FORMAT_LABELS[campaign.format]}
          </span>
        </div>
      }
      headerRight={
        <div className="flex shrink-0 items-center gap-1">
          <EditIconButton disabled={busy} onClick={onEdit} title="Enviar publicidad al constructor" />
          <DuplicateIconButton disabled={busy} onClick={onDuplicate} title="Duplicar publicidad" />
          <DeleteIconButton disabled={busy} onClick={onDelete} title="Eliminar publicidad" />
        </div>
      }
      footer={
        <div className="grid w-full grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onToggleVisibility('showAdmin', !campaign.showAdmin)}
            className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded border px-2 text-[11px] font-bold transition ${
              campaign.showAdmin
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'border-control bg-button-secondary text-muted'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>Mostrar Admin: {campaign.showAdmin ? 'Sí' : 'No'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onToggleVisibility('showClient', !campaign.showClient)}
            className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded border px-2 text-[11px] font-bold transition ${
              campaign.showClient
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'border-control bg-button-secondary text-muted'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>Mostrar Cliente: {campaign.showClient ? 'Sí' : 'No'}</span>
          </button>
        </div>
      }
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onZoom}
          title="Ampliar vista previa"
          className="group relative w-28 shrink-0 cursor-pointer overflow-hidden rounded border border-subtle bg-input"
        >
          <DynamicLayerCanvasPreview
            format={campaign.format}
            bgColor={campaign.bgColor}
            layers={campaign.layers}
            resolveImageUrl={(assetKey, updatedAt) => resolveAdAssetUrl(API_BASE, assetKey, updatedAt)}
            dynamicContext={dynamicContext}
          />
          <span className="absolute right-1 bottom-1 z-20 inline-flex items-center gap-0.5 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-white opacity-90 transition group-hover:opacity-100">
            <ZoomIn className="h-2.5 w-2.5" /> + Ampliar
          </span>
        </button>

        <div className="min-w-0 flex-1 space-y-1 text-[11px] leading-tight text-muted">
          <div>
            Orden en vista: <strong className="text-primary">#{index + 1}</strong>
          </div>
          <div>
            Capas guardadas: <strong className="text-primary">{campaign.layers.length}</strong>
          </div>
          <div className="text-[10px]">
            {campaign.layers.some((l) => l.type === 'text' && l.text.includes('{{'))
              ? 'Contiene tasas/datos dinámicos en tiempo real'
              : 'Composición estática por capas'}
          </div>
        </div>
      </div>
    </SubCard>
  );
}
