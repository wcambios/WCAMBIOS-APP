import { ADVERTISING_FONTS, ROUNDED_OUTLINE_FONTS } from '@wcambios/domain';
import {
  ColorPicker,
  Input,
  Modal,
  NumericInput,
  OutlinedTextBlock,
  loadAdvertisingFontsOnDemand,
} from '@wcambios/ui';
import { Eye } from 'lucide-react';
import { useEffect, useState } from 'react';

interface FontOutlineCompareModalProps {
  open: boolean;
  onClose: () => void;
  initialText?: string;
  initialStrokeWidth?: number;
  initialColor?: string;
  initialStrokeColor?: string;
  canvasBgColor?: string;
}

/**
 * Comparador visual de las 20 fuentes publicitarias: muestra lado a lado
 * el Borde Normal original (-webkit-text-stroke) vs. Borde Redondeado (Canvas 2D)
 * para revisar manualmente cuáles fuentes requieren cada modo.
 */
export function FontOutlineCompareModal({
  open,
  onClose,
  initialText = 'WCAMBIOS 1.098',
  initialStrokeWidth = 6,
  initialColor = '#FFFFFF',
  initialStrokeColor = '#F59E0B',
  canvasBgColor = '#06154F',
}: FontOutlineCompareModalProps) {
  const [sampleText, setSampleText] = useState(initialText);
  const [strokeWidth, setStrokeWidth] = useState(initialStrokeWidth > 0 ? initialStrokeWidth : 6);
  const [textColor, setTextColor] = useState(initialColor);
  const [strokeColor, setStrokeColor] = useState(initialStrokeColor);

  useEffect(() => {
    if (open) {
      loadAdvertisingFontsOnDemand();
      setSampleText(initialText.trim() ? initialText.slice(0, 28) : 'WCAMBIOS 1.098');
      setStrokeWidth(initialStrokeWidth > 0 ? initialStrokeWidth : 6);
      setTextColor(initialColor || '#FFFFFF');
      setStrokeColor(initialStrokeColor || '#F59E0B');
    }
  }, [open, initialText, initialStrokeWidth, initialColor, initialStrokeColor]);

  const strokePx = strokeWidth > 0 ? Math.max(0.8, strokeWidth * 0.42) : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      fullScreenMobile
      desktopInset
      compactHeader
      icon={<Eye className="h-4 w-4 shrink-0 text-accent" />}
      title="Comparador de 20 Fuentes (Normal vs Redondeado)"
      maxWidthClass="max-w-4xl"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden p-0"
    >
      <div className="grid shrink-0 grid-cols-1 gap-2 border-b border-subtle bg-card/80 p-2 sm:grid-cols-[1fr_110px_auto_auto] sm:items-end">
        <div>
          <div className="mb-1 text-[10px] font-bold tracking-wider text-muted uppercase">Texto de prueba</div>
          <Input
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
            onClear={() => setSampleText('WCAMBIOS 1.098')}
            placeholder="WCAMBIOS 1.098"
            className="text-xs font-bold"
          />
        </div>
        <div>
          <div className="mb-1 text-[10px] font-bold tracking-wider text-muted uppercase">Contorno</div>
          <NumericInput
            min={0}
            max={20}
            step={0.5}
            decimals={2}
            ariaLabel="Grosor de prueba"
            value={strokeWidth}
            onChange={setStrokeWidth}
          />
        </div>
        <ColorPicker
          compact
          variant="swatch"
          showText={false}
          label="Texto"
          value={textColor}
          onChange={setTextColor}
          onEmpty={() => setTextColor('#FFFFFF')}
        />
        <ColorPicker
          compact
          variant="swatch"
          showText={false}
          label="Borde"
          value={strokeWidth > 0 ? strokeColor : ''}
          onChange={(c) => {
            setStrokeColor(c);
            if (strokeWidth === 0) setStrokeWidth(6);
          }}
          onEmpty={() => setStrokeWidth(0)}
        />
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-2 sm:p-3">
        {ADVERTISING_FONTS.map((font) => {
          const previewWeight = font.weights.includes(800 as never)
            ? 800
            : font.weights.includes(700 as never)
              ? 700
              : font.weights[font.weights.length - 1];
          const isRoundedAuto = ROUNDED_OUTLINE_FONTS.includes(font.family);

          return (
            <div key={font.family} className="overflow-hidden rounded-md border border-subtle bg-card-elevated/40">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle/70 px-2.5 py-1.5 text-xs">
                <div className="flex items-center gap-2">
                  <span style={{ fontFamily: `"${font.family}", sans-serif` }} className="text-sm font-bold text-primary">
                    {font.family}
                  </span>
                  <span className="text-[10px] text-muted">
                    {font.category} · peso {previewWeight}
                  </span>
                </div>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    isRoundedAuto
                      ? 'bg-accent-soft text-accent'
                      : 'border border-subtle bg-input text-muted'
                  }`}
                >
                  Auto actual: {isRoundedAuto ? 'Redondeado (Canvas 2D)' : 'Normal (Original)'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 p-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="text-[10px] font-bold text-muted uppercase">Borde Normal (Original)</div>
                  <div
                    style={{ backgroundColor: canvasBgColor || '#06154F' }}
                    className="flex min-h-[56px] items-center justify-center overflow-hidden rounded border border-subtle px-2 py-1"
                  >
                    <OutlinedTextBlock
                      responsiveFit
                      outlineMode="normal"
                      text={sampleText || 'WCAMBIOS 1.098'}
                      fontFamily={font.family}
                      fontWeight={previewWeight}
                      fontSizePx={22}
                      lineHeight={1.15}
                      letterSpacingPx={0}
                      maxWidthPx={320}
                      align="center"
                      color={textColor}
                      strokeWidthPx={strokePx}
                      strokeColor={strokeColor}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] font-bold text-accent uppercase">Borde Redondeado (Canvas 2D)</div>
                  <div
                    style={{ backgroundColor: canvasBgColor || '#06154F' }}
                    className="flex min-h-[56px] items-center justify-center overflow-hidden rounded border border-subtle px-2 py-1"
                  >
                    <OutlinedTextBlock
                      responsiveFit
                      outlineMode="rounded"
                      text={sampleText || 'WCAMBIOS 1.098'}
                      fontFamily={font.family}
                      fontWeight={previewWeight}
                      fontSizePx={22}
                      lineHeight={1.15}
                      letterSpacingPx={0}
                      maxWidthPx={320}
                      align="center"
                      color={textColor}
                      strokeWidthPx={strokePx}
                      strokeColor={strokeColor}
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
