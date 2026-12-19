import {
  ADVERTISING_FONTS,
  resolveDynamicTemplate,
  resolveEffectiveOutlineMode,
  type CreativeTextLayer,
  type DynamicAdsContext,
} from '@wcambios/domain';
import {
  Button,
  Modal,
  OutlinedTextBlock,
  Textarea,
  loadAdvertisingFontsOnDemand,
} from '@wcambios/ui';
import { Type } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DynamicTokenPicker } from './DynamicTokenPicker.tsx';

interface TextLayerModalProps {
  open: boolean;
  initialLayer: CreativeTextLayer | null;
  canvasBgColor?: string;
  dynamicContext?: DynamicAdsContext;
  onClose: () => void;
  onSave: (layer: CreativeTextLayer) => void;
}

function createDefaultTextLayer(): CreativeTextLayer {
  return {
    id: `txt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'text',
    name: 'Texto',
    text: '',
    fontFamily: 'Montserrat',
    fontWeight: 800,
    italic: false,
    fontSizePct: 6,
    align: 'center',
    color: '#FFFFFF',
    strokeColor: '#000000',
    strokeWidth: 0,
    shadowEnabled: true,
    shadowColor: '#000000',
    shadowDirection: 'bc',
    shadowSize: 2,
    lineHeight: 1.15,
    letterSpacing: 0,
    maxWidthPct: 90,
    outlineMode: 'auto',
    x: 50,
    y: 50,
    scale: 100,
    rotation: 0,
    opacity: 100,
    visible: true,
  };
}

/**
 * Modal de texto enfocado únicamente en contenido manual y tokens dinámicos
 * (los controles de Tipografía, Caja, Colores, Contorno y Espaciado viven ahora en el panel lateral / bajo Zoom).
 */
export function TextLayerModal({
  open,
  initialLayer,
  canvasBgColor = '#06154F',
  dynamicContext,
  onClose,
  onSave,
}: TextLayerModalProps) {
  const [draft, setDraft] = useState<CreativeTextLayer>(createDefaultTextLayer);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    loadAdvertisingFontsOnDemand();
    setDraft(initialLayer ? { ...initialLayer } : createDefaultTextLayer());
  }, [open, initialLayer]);

  const fontMeta =
    ADVERTISING_FONTS.find((f) => f.family === draft.fontFamily) || ADVERTISING_FONTS[0];
  const resolvedPreview = dynamicContext
    ? resolveDynamicTemplate(draft.text, dynamicContext)
    : draft.text;

  const insertTokenAtCursor = (token: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? draft.text.length;
    const end = el?.selectionEnd ?? draft.text.length;
    const nextText = `${draft.text.slice(0, start)}${token}${draft.text.slice(end)}`;
    setDraft((prev) => ({ ...prev, text: nextText }));
    window.setTimeout(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      const pos = start + token.length;
      textareaRef.current.setSelectionRange(pos, pos);
    }, 10);
  };

  const handleConfirm = () => {
    const cleanText = draft.text.trim() ? draft.text : 'Texto';
    const shortTitle = cleanText.replace(/\s+/g, ' ').trim().slice(0, 40);
    onSave({ ...draft, text: cleanText, name: shortTitle || 'Texto' });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      fullScreenMobile
      desktopInset
      compactHeader
      icon={<Type className="h-4 w-4 shrink-0 text-accent" />}
      title={initialLayer ? 'Editar Contenido de Texto' : 'Agregar Capa de Texto'}
      maxWidthClass="max-w-2xl"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden p-0"
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onClose} className="text-xs">
            Cancelar
          </Button>
          <Button onClick={handleConfirm} className="text-xs">
            {initialLayer ? 'Guardar Texto' : 'Agregar Texto'}
          </Button>
        </div>
      }
    >
      {/* Visor fijo superior usando el color real de fondo del lienzo */}
      <div className="shrink-0 border-b border-subtle bg-card/80 p-[5px] sm:p-2.5">
        <div
          style={{ backgroundColor: canvasBgColor || '#06154F' }}
          className="relative flex min-h-[82px] max-h-[140px] items-center justify-center overflow-auto rounded-md border border-subtle p-2.5 shadow-inner"
        >
          <OutlinedTextBlock
            responsiveFit
            outlineMode={resolveEffectiveOutlineMode(draft.fontFamily, draft.outlineMode)}
            text={resolvedPreview || 'Escribe tu texto...'}
            fontFamily={draft.fontFamily}
            fontWeight={draft.fontWeight}
            italic={draft.italic && fontMeta.italic}
            fontSizePx={Math.max(13, Math.min(34, draft.fontSizePct * 3))}
            lineHeight={draft.lineHeight}
            letterSpacingPx={draft.letterSpacing * 0.5}
            maxWidthPx={Math.max(90, (draft.maxWidthPct / 100) * 340)}
            align={draft.align}
            color={draft.color}
            strokeWidthPx={draft.strokeWidth > 0 ? Math.max(0.6, draft.strokeWidth * 0.25) : 0}
            strokeColor={draft.strokeColor}
            shadowEnabled={draft.shadowEnabled}
            shadowColor={draft.shadowColor}
            shadowDirection={draft.shadowDirection}
            shadowSize={draft.shadowSize}
          />
        </div>
      </div>

      {/* Área scrolleable dedicada a contenido manual y datos dinámicos */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-[5px] sm:p-3">
        <div className="space-y-2 rounded-md border border-subtle bg-card-elevated/40 p-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-muted uppercase">
            <Type className="h-3.5 w-3.5 text-accent" />
            <span>Texto Manual y Datos Dinámicos</span>
          </div>
          <Textarea
            ref={textareaRef}
            rows={4}
            value={draft.text}
            onChange={(e) => setDraft((prev) => ({ ...prev, text: e.target.value }))}
            onClear={() => setDraft((prev) => ({ ...prev, text: '' }))}
            placeholder="Escribe el texto o inserta tasas y datos dinámicos abajo..."
            className="text-sm leading-snug"
          />
          {dynamicContext && (
            <DynamicTokenPicker context={dynamicContext} onInsertToken={insertTokenAtCursor} />
          )}
        </div>
      </div>
    </Modal>
  );
}
