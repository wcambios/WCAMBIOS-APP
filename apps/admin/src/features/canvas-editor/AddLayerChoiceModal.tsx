import { Button, Modal } from '@wcambios/ui';
import { ImagePlus, Type } from 'lucide-react';

interface AddLayerChoiceModalProps {
  open: boolean;
  onClose: () => void;
  onPickImage: () => void;
  onPickText: () => void;
  supportsDynamicTokens?: boolean;
}

/** Modal del botón "+" para agregar una nueva capa de Imagen o Texto al lienzo. */
export function AddLayerChoiceModal({
  open,
  onClose,
  onPickImage,
  onPickText,
  supportsDynamicTokens = false,
}: AddLayerChoiceModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Agregar Elemento al Lienzo" maxWidthClass="max-w-lg">
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => {
            onClose();
            onPickImage();
          }}
          className="flex min-h-[54px] w-full cursor-pointer items-center gap-3 rounded-md border border-control bg-button-secondary px-3 py-2 text-left transition hover:border-accent-subtle hover:bg-accent-soft"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-accent-soft text-accent">
            <ImagePlus className="h-5 w-5" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-sm font-extrabold text-primary">Imagen / Fondo / Logo</div>
            <div className="text-[11px] text-muted">Sube PNG, WebP o JPG optimizado con transparencia</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onPickText();
          }}
          className="flex min-h-[54px] w-full cursor-pointer items-center gap-3 rounded-md border border-control bg-button-secondary px-3 py-2 text-left transition hover:border-accent-subtle hover:bg-accent-soft"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-accent-soft text-accent">
            <Type className="h-5 w-5" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-sm font-extrabold text-primary">
              {supportsDynamicTokens ? 'Texto o Tasa Dinámica' : 'Texto Publicitario'}
            </div>
            <div className="text-[11px] text-muted">
              {supportsDynamicTokens
                ? '20 fuentes + tasas, dólares y notas en tiempo real'
                : '20 fuentes, alineación simétrica, contorno y sombra'}
            </div>
          </div>
        </button>

        <div className="pt-1">
          <Button variant="secondary" onClick={onClose} className="w-full text-xs">
            Cerrar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
