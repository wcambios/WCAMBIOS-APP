import {
  ADVERTISING_FONTS,
  FONT_WEIGHT_LABELS,
  resolveEffectiveOutlineMode,
  type CreativeTextLayer,
  type TextAlign,
  type TextOutlineMode,
} from '@wcambios/domain';
import {
  Checkbox,
  ColorPicker,
  NumericInput,
  SearchableSelect,
  ensureAdvertisingFontsReady,
  loadAdvertisingFontsOnDemand,
} from '@wcambios/ui';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Eye, Palette, Sliders } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FontOutlineCompareModal } from './FontOutlineCompareModal.tsx';
import { NinePointDirectionGrid } from './SnapAnchorSelector.tsx';

interface TextLayerStylePanelProps {
  layer: CreativeTextLayer;
  canvasBgColor?: string;
  section?: 'all' | 'typography' | 'colors';
  onChangeLayer: (patch: Partial<CreativeTextLayer>) => void;
}

/**
 * Panel directo de estilos tipográficos y apariencia para la capa de texto activa:
 * segmentable por pestañas (`typography` / `colors`) en Móvil y PC.
 */
export function TextLayerStylePanel({
  layer,
  canvasBgColor = '#06154F',
  section = 'all',
  onChangeLayer,
}: TextLayerStylePanelProps) {
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    loadAdvertisingFontsOnDemand();
    const preloadList = ADVERTISING_FONTS.map((f) => ({
      family: f.family,
      weight: f.weights.includes(400) ? 400 : (f.weights[0] ?? 400),
      italic: false,
    }));
    void ensureAdvertisingFontsReady(preloadList);
  }, []);

  const fontMeta =
    ADVERTISING_FONTS.find((f) => f.family === layer.fontFamily) || ADVERTISING_FONTS[0];

  const currentMode: TextOutlineMode = layer.outlineMode || 'auto';
  const effectiveAutoMode = resolveEffectiveOutlineMode(layer.fontFamily, 'auto');

  const fontOptions = ADVERTISING_FONTS.map((font) => ({
    value: font.family,
    label: font.family,
    sublabel: font.category,
    labelStyle: {
      fontFamily: `"${font.family}", "Montserrat", sans-serif`,
      fontWeight: font.weights.includes(400) ? 400 : (font.weights[0] ?? 400),
      fontSynthesis: 'none' as const,
      fontSize: '16px',
      lineHeight: 1.35,
      letterSpacing: '0.025em',
    },
  }));

  const weightOptions = fontMeta.weights.map((w) => ({
    value: String(w),
    label: `${w} (${FONT_WEIGHT_LABELS[w] || 'Peso'})`,
    labelStyle: {
      fontFamily: `"${layer.fontFamily}", "Montserrat", sans-serif`,
      fontWeight: w,
    },
  }));

  const showTypography = section === 'all' || section === 'typography';
  const showColors = section === 'all' || section === 'colors';

  return (
    <>
      <div className="space-y-2">
        {showTypography && (
          /* Bloque 1: Tipografía, Alineación y Caja */
          <div className="space-y-2 rounded-md border border-subtle bg-input/70 p-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">
              <Sliders className="h-3.5 w-3.5 text-accent" />
              <span>Tipografía, Alineación y Caja</span>
            </div>
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              title="Comparar las 20 fuentes con borde Normal vs Redondeado"
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-accent-subtle bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent transition hover:opacity-85"
            >
              <Eye className="h-3 w-3" />
              <span>Probar 20</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[1fr_165px] sm:items-end">
            <SearchableSelect
              compact
              label="Fuente (20 Publicitarias)"
              value={layer.fontFamily}
              options={fontOptions}
              onChange={(nextFamily) => {
                const nextMeta =
                  ADVERTISING_FONTS.find((f) => f.family === nextFamily) || ADVERTISING_FONTS[0];
                const closestWeight = nextMeta.weights.reduce((prev, curr) =>
                  Math.abs(curr - layer.fontWeight) < Math.abs(prev - layer.fontWeight) ? curr : prev,
                );
                onChangeLayer({
                  fontFamily: nextMeta.family,
                  fontWeight: closestWeight,
                  italic: nextMeta.italic ? layer.italic : false,
                });
              }}
            />

            <SearchableSelect
              compact
              label="Grosor"
              value={String(layer.fontWeight)}
              options={weightOptions}
              onChange={(val) => onChangeLayer({ fontWeight: Number(val) || 400 })}
            />
          </div>

          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <div>
              <div className="mb-1 text-[10px] font-bold text-muted uppercase">Alineación</div>
              <div className="grid grid-cols-4 gap-0.5 rounded-md border border-subtle bg-card p-0.5">
                {(
                  [
                    { id: 'left', Icon: AlignLeft, title: 'Izquierda' },
                    { id: 'center', Icon: AlignCenter, title: 'Centro (simétrico)' },
                    { id: 'right', Icon: AlignRight, title: 'Derecha' },
                    { id: 'justify', Icon: AlignJustify, title: 'Justificado' },
                  ] as const
                ).map(({ id, Icon, title }) => (
                  <button
                    key={id}
                    type="button"
                    title={title}
                    onClick={() => onChangeLayer({ align: id as TextAlign })}
                    className={`flex min-h-[30px] cursor-pointer items-center justify-center rounded transition ${
                      layer.align === id ? 'selected-subtle hover:opacity-85' : 'text-muted hover:text-primary'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </div>

            <div className="pb-1">
              <Checkbox
                label="Cursiva"
                disabled={!fontMeta.italic}
                checked={layer.italic && fontMeta.italic}
                onChange={(e) => onChangeLayer({ italic: e.target.checked })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <div className="mb-1 text-[10px] font-bold text-muted uppercase">Tamaño</div>
              <NumericInput
                compact
                min={0.8}
                max={30}
                step={0.01}
                decimals={2}
                minDecimals={2}
                suffix="%"
                ariaLabel="Tamaño de texto"
                value={layer.fontSizePct}
                onChange={(next) => onChangeLayer({ fontSizePct: next })}
              />
            </div>
            <div>
              <div className="mb-1 text-[10px] font-bold text-muted uppercase">Ancho Máx</div>
              <NumericInput
                compact
                min={15}
                max={100}
                step={1}
                decimals={0}
                suffix="%"
                ariaLabel="Ancho máximo de texto"
                value={layer.maxWidthPct}
                onChange={(next) => onChangeLayer({ maxWidthPct: next })}
              />
            </div>
          </div>

          {/* Selector de revisión manual de bordes */}
          <div className="space-y-1 border-t border-subtle/60 pt-1.5">
            <div className="flex items-center justify-between text-[10px] text-muted">
              <span className="font-bold uppercase">Borde de Letra (Prueba)</span>
              <span>Auto → {effectiveAutoMode === 'rounded' ? 'Redondeado' : 'Normal'}</span>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded border border-subtle bg-card p-0.5">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'rounded', label: 'Redondeado' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeLayer({ outlineMode: opt.id })}
                  className={`min-h-[26px] cursor-pointer rounded text-[10px] font-bold transition ${
                    currentMode === opt.id ? 'selected-subtle hover:opacity-85' : 'text-muted hover:text-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        )}

        {showColors && (
          /* Bloque 2: Colores, Contorno y Espaciado */
          <div className="space-y-2 rounded-md border border-subtle bg-input/70 p-2">
          <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">
            <Palette className="h-3.5 w-3.5 text-accent" />
            <span>Colores, Contorno y Espaciado</span>
          </div>

          <div className="grid grid-cols-2 items-end gap-2">
            <ColorPicker
              compact
              variant="input"
              label="Color Texto"
              value={layer.color}
              onChange={(hex) => onChangeLayer({ color: hex })}
              onEmpty={() => onChangeLayer({ color: '#FFFFFF' })}
              emptyTitle="Restaurar blanco (#FFFFFF)"
            />

            <div>
              <div className="mb-1 text-[10px] font-bold text-muted uppercase">
                Contorno ({layer.strokeWidth})
              </div>
              <div className="flex items-center gap-1.5">
                <ColorPicker
                  compact
                  variant="swatch"
                  showText={false}
                  ariaLabel="Color de contorno"
                  value={layer.strokeWidth > 0 ? layer.strokeColor : ''}
                  onChange={(hex) =>
                    onChangeLayer({
                      strokeColor: hex,
                      strokeWidth: layer.strokeWidth > 0 ? layer.strokeWidth : 4,
                    })
                  }
                  onEmpty={() => onChangeLayer({ strokeWidth: 0 })}
                  emptyTitle="Quitar contorno (0)"
                />
                <NumericInput
                  compact
                  min={0}
                  max={20}
                  step={0.5}
                  decimals={2}
                  ariaLabel="Grosor de contorno"
                  value={layer.strokeWidth}
                  onChange={(next) => onChangeLayer({ strokeWidth: next })}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <div className="mb-1 text-[10px] font-bold text-muted uppercase">Interlineado</div>
              <NumericInput
                compact
                min={0.5}
                max={3.5}
                step={0.01}
                decimals={3}
                minDecimals={2}
                fineStepDecimals={3}
                ariaLabel="Interlineado"
                value={layer.lineHeight}
                onChange={(next) => onChangeLayer({ lineHeight: next })}
              />
            </div>
            <div>
              <div className="mb-1 text-[10px] font-bold text-muted uppercase">Espaciado</div>
              <NumericInput
                compact
                min={-5}
                max={30}
                step={0.5}
                decimals={2}
                allowNegative
                ariaLabel="Espaciado entre letras"
                value={layer.letterSpacing}
                onChange={(next) => onChangeLayer({ letterSpacing: next })}
              />
            </div>
          </div>

          <div className="space-y-2 rounded border border-subtle bg-card/60 px-2 py-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Checkbox
                label="Sombra legible"
                checked={layer.shadowEnabled}
                onChange={(e) => onChangeLayer({ shadowEnabled: e.target.checked })}
              />
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-muted uppercase">Color sombra:</span>
                <ColorPicker
                  compact
                  variant="swatch"
                  showText={false}
                  position="top"
                  ariaLabel="Color de sombra"
                  value={layer.shadowEnabled ? layer.shadowColor : ''}
                  onChange={(hex) => onChangeLayer({ shadowColor: hex, shadowEnabled: true })}
                  onEmpty={() => onChangeLayer({ shadowEnabled: false })}
                  emptyTitle="Desactivar sombra"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-subtle/50 pt-1.5">
              <div className="w-[116px] shrink-0">
                <div className="mb-0.5 text-[10px] font-bold text-muted uppercase">Tamaño</div>
                <NumericInput
                  compact
                  min={0}
                  max={20}
                  step={0.5}
                  decimals={2}
                  ariaLabel="Tamaño de sombra"
                  value={layer.shadowSize ?? 2}
                  onChange={(nextSize) =>
                    onChangeLayer({
                      shadowSize: nextSize,
                      shadowEnabled: nextSize > 0 ? true : layer.shadowEnabled,
                    })
                  }
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-muted uppercase">Dirección:</span>
                <NinePointDirectionGrid
                  value={layer.shadowDirection ?? 'bc'}
                  ariaLabel="Dirección de sombra"
                  onChange={(nextDir) =>
                    onChangeLayer({ shadowDirection: nextDir, shadowEnabled: true })
                  }
                />
              </div>
            </div>
          </div>
        </div>
        )}
      </div>

      <FontOutlineCompareModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        initialText={layer.text}
        initialStrokeWidth={layer.strokeWidth > 0 ? layer.strokeWidth : 6}
        initialColor={layer.color}
        initialStrokeColor={layer.strokeColor}
        canvasBgColor={canvasBgColor}
      />
    </>
  );
}
