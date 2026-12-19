import type { CreativeLayer } from '@wcambios/domain';
import { DeleteIconButton, EditIconButton, IconButton } from '@wcambios/ui';
import { Eye, EyeOff, GripVertical, Image as ImageIcon, Sparkles, Type } from 'lucide-react';
import type { PointerEvent as ReactPointerEvent } from 'react';

interface LayerCardProps {
  layer: CreativeLayer;
  index: number;
  selected: boolean;
  isDragSource?: boolean;
  isReorderModeActive?: boolean;
  previewImageUrl?: string;
  resolvedPreviewText?: string;
  onSelect: () => void;
  onReorderPointerDown?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onToggleVisible: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * Tarjeta de capa en el panel izquierdo/inferior:
 * clic sostenido (~160ms) sobre cualquier parte de la tarjeta para reordenar en PC y móvil,
 * vista previa visual a la izquierda y botones maestros Editar/Eliminar siempre accesibles.
 */
export function LayerCard({
  layer,
  index,
  selected,
  isDragSource = false,
  isReorderModeActive = false,
  previewImageUrl,
  resolvedPreviewText,
  onSelect,
  onReorderPointerDown,
  onToggleVisible,
  onEdit,
  onDelete,
}: LayerCardProps) {
  const isImage = layer.type === 'image';
  const hasDynamicToken = layer.type === 'text' && layer.text.includes('{{');
  const displayText =
    layer.type === 'text'
      ? (resolvedPreviewText ?? layer.text).replace(/\s+/g, ' ').trim() || '(Texto vacío)'
      : layer.name;

  return (
    <div
      data-layer-card-id={layer.id}
      data-layer-card-index={index}
      onPointerDown={onReorderPointerDown}
      onContextMenu={(e) => e.preventDefault()}
      onClick={onSelect}
      style={{
        touchAction: isReorderModeActive ? 'none' : 'auto',
        WebkitTouchCallout: 'none',
        WebkitUserSelect: 'none',
      }}
      className={`flex select-none items-center gap-1.5 rounded-md border px-1.5 py-1.5 transition ${
        isDragSource
          ? 'z-10 scale-[1.01] cursor-grabbing border-2 border-[#2548E8] bg-[#2548E8]/20 ring-2 ring-[#2548E8] shadow-md'
          : selected
            ? 'cursor-grab border-accent bg-accent-soft/40 shadow-xs'
            : 'cursor-grab border-subtle bg-subcard hover:border-accent-subtle'
      } ${!layer.visible && !isDragSource ? 'opacity-60' : ''}`}
    >
      <div className="flex shrink-0 items-center gap-1">
        <span
          data-layer-drag-handle={layer.id}
          aria-hidden="true"
          className={`flex h-6 w-4 shrink-0 items-center justify-center rounded transition ${
            isDragSource ? 'bg-[#2548E8] text-white' : 'text-muted/60'
          }`}
        >
          <GripVertical className="h-3.5 w-3.5 pointer-events-none" />
        </span>
        {isImage && previewImageUrl ? (
          <img
            src={previewImageUrl}
            alt={layer.name}
            draggable={false}
            className="pointer-events-none h-9 w-9 shrink-0 rounded border border-subtle bg-[#040d3a] object-contain"
          />
        ) : isImage ? (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-subtle bg-accent-soft text-accent">
            <ImageIcon className="h-4 w-4" />
          </div>
        ) : hasDynamicToken ? (
          <div
            title="Capa dinámica en tiempo real"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-emerald-500/35 bg-emerald-500/15 text-emerald-500"
          >
            <Sparkles className="h-4 w-4" />
          </div>
        ) : (
          <div
            title="Capa de texto manual"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-accent/25 bg-accent-soft text-accent"
          >
            <Type className="h-4 w-4" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 text-[10px] font-bold text-muted">
          <span>#{index + 1}</span>
          {hasDynamicToken && (
            <span className="rounded bg-emerald-500/15 px-1 text-[9px] font-extrabold text-emerald-500">
              DINÁMICO
            </span>
          )}
          <span className="truncate text-[10px] text-primary/80">{isImage ? 'Imagen' : layer.fontFamily}</span>
        </div>

        <p className="mt-0.5 line-clamp-2 text-[11px] leading-tight font-semibold break-words text-primary">
          {displayText}
        </p>
      </div>

      <div
        className="flex shrink-0 items-center gap-1"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <IconButton
          size="xs"
          variant="ghost"
          title={layer.visible ? 'Ocultar capa' : 'Mostrar capa'}
          onClick={onToggleVisible}
        >
          {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-muted" />}
        </IconButton>
        <EditIconButton
          onClick={onEdit}
          title={isImage ? 'Reemplazar imagen' : 'Editar texto y estilo'}
        />
        <DeleteIconButton onClick={onDelete} title="Eliminar capa" />
      </div>
    </div>
  );
}
