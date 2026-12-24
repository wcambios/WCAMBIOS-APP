import type { CreativeGrid } from '@wcambios/domain';
import { Button, ColorPicker, Modal, NumericInput } from '@wcambios/ui';
import { Grid3x3 } from 'lucide-react';
import { useEffect, useState } from 'react';

interface GridGuidesModalProps {
  open: boolean;
  value: CreativeGrid;
  onClose: () => void;
  onApply: (next: CreativeGrid) => void;
}

const PRESETS: Array<{ label: string; grid: CreativeGrid }> = [
  { label: 'Sin Guías', grid: { vertical: 0, horizontal: 0 } },
  { label: '2×2', grid: { vertical: 2, horizontal: 2 } },
  { label: '3×3', grid: { vertical: 3, horizontal: 3 } },
  { label: '4×4', grid: { vertical: 4, horizontal: 4 } },
  { label: '5×5', grid: { vertical: 5, horizontal: 5 } },
];

/** Modal "+ Guías": preset "Sin Guías" (0×0), rápidos (2×2 a 5×5) y líneas guía exactas V×H. */
export function GridGuidesModal({ open, value, onClose, onApply }: GridGuidesModalProps) {
  const [verticalVal, setVerticalVal] = useState(value.vertical);
  const [horizontalVal, setHorizontalVal] = useState(value.horizontal);
  const [colorVal, setColorVal] = useState(value.color ?? '');

  useEffect(() => {
    if (open) {
      setVerticalVal(value.vertical);
      setHorizontalVal(value.horizontal);
      setColorVal(value.color ?? '');
    }
  }, [open, value.vertical, value.horizontal, value.color]);

  const handleApplyCustom = () => {
    onApply({
      vertical: Math.max(0, Math.trunc(verticalVal)),
      horizontal: Math.max(0, Math.trunc(horizontalVal)),
      ...(colorVal ? { color: colorVal } : {}),
    });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Configurar Guías del Lienzo" maxWidthClass="max-w-sm">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold tracking-wider text-muted uppercase">Guías Rápidas</div>
          <div className="grid grid-cols-5 gap-1">
            {PRESETS.map((preset) => {
              const active =
                value.vertical === preset.grid.vertical && value.horizontal === preset.grid.horizontal;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    onApply({
                      ...preset.grid,
                      ...(colorVal ? { color: colorVal } : {}),
                    });
                    onClose();
                  }}
                  className={`min-h-[38px] cursor-pointer rounded-md border px-1 text-center text-[11px] leading-tight font-extrabold transition ${
                    active
                      ? 'selected-subtle shadow-btn hover:opacity-85'
                      : 'border-control bg-button-secondary text-primary hover:border-accent-subtle hover:bg-accent-soft hover:text-accent'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 rounded-md border border-subtle bg-input/60 p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-muted uppercase">
            <Grid3x3 className="h-3.5 w-3.5 text-accent" />
            <span>Guías Personalizadas</span>
          </div>
          <p className="text-[11px] leading-tight text-muted">
            Indica la cantidad exacta de líneas guía verticales y horizontales distribuidas equitativamente (0 = sin guías en ese eje).
          </p>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-primary">Verticales (Líneas)</label>
              <NumericInput
                min={0}
                max={40}
                step={1}
                decimals={0}
                ariaLabel="Guías verticales"
                value={verticalVal}
                onChange={setVerticalVal}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-primary">Horizontales (Líneas)</label>
              <NumericInput
                min={0}
                max={40}
                step={1}
                decimals={0}
                ariaLabel="Guías horizontales"
                value={horizontalVal}
                onChange={setHorizontalVal}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-subtle/60 pt-2">
            <span className="text-[11px] font-semibold text-primary">Color de las guías</span>
            <ColorPicker
              compact
              variant="button"
              inlineLabel="Guías"
              showText={false}
              ariaLabel="Color de las guías del lienzo"
              value={colorVal}
              onChange={setColorVal}
              onEmpty={() => setColorVal('')}
              emptyTitle="Restaurar color sutil predeterminado"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button variant="secondary" onClick={onClose} className="text-xs">
            Cancelar
          </Button>
          <Button onClick={handleApplyCustom} className="text-xs">
            Aplicar Guías
          </Button>
        </div>
      </div>
    </Modal>
  );
}
