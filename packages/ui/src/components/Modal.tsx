import { X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  icon?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  maxWidthClass?: string;
  fullScreenMobile?: boolean;
  desktopInset?: boolean;
  compactHeader?: boolean;
  keyboardAware?: boolean;
  closeOnBackdrop?: boolean;
  bodyClassName?: string;
}

let openModalCount = 0;

export function Modal({
  open,
  onClose,
  title,
  icon,
  footer,
  children,
  maxWidthClass = 'max-w-lg',
  fullScreenMobile = false,
  desktopInset = false,
  compactHeader = false,
  keyboardAware = false,
  closeOnBackdrop = true,
  bodyClassName,
}: ModalProps) {
  const [viewportBox, setViewportBox] = useState<{ height: number; offsetTop: number } | null>(null);

  useEffect(() => {
    if (!open) return;

    openModalCount += 1;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.body.style.overflow = '';
      }
    };
  }, [open, onClose]);

  // Ajusta el área útil del modal cuando aparece el teclado virtual en móviles
  useEffect(() => {
    if (!open || !keyboardAware || typeof window === 'undefined') {
      setViewportBox(null);
      return;
    }
    const vv = window.visualViewport;
    if (!vv) return;

    const updateBox = () => {
      if (window.innerWidth >= 640) {
        setViewportBox(null);
        return;
      }
      setViewportBox({ height: vv.height, offsetTop: vv.offsetTop });
    };

    updateBox();
    vv.addEventListener('resize', updateBox);
    vv.addEventListener('scroll', updateBox);
    return () => {
      vv.removeEventListener('resize', updateBox);
      vv.removeEventListener('scroll', updateBox);
    };
  }, [open, keyboardAware]);

  if (!open || typeof document === 'undefined') return null;

  const isEdgeLayout = fullScreenMobile && desktopInset;

  return createPortal(
    <div
      style={
        keyboardAware && viewportBox
          ? { height: `${viewportBox.height}px`, top: `${viewportBox.offsetTop}px`, bottom: 'auto' }
          : undefined
      }
      className={`fixed inset-0 z-[100] flex justify-center bg-black/60 backdrop-blur-xs ${
        isEdgeLayout
          ? 'items-stretch p-0 sm:items-center sm:px-4 sm:py-[10px]'
          : keyboardAware
            ? 'items-center px-3 py-3 sm:p-4'
            : 'items-end p-0 sm:items-center sm:p-4'
      }`}
      onClick={closeOnBackdrop ? onClose : undefined}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`flex w-full ${maxWidthClass} flex-col overflow-hidden bg-card shadow-2xl ${
          isEdgeLayout
            ? 'h-dvh max-h-dvh rounded-none border-0 border-subtle sm:h-auto sm:max-h-[calc(100dvh-20px)] sm:rounded-lg sm:border sm:border-subtle'
            : keyboardAware
              ? 'max-h-[calc(100%-0.5rem)] rounded-lg border border-subtle'
              : 'max-h-[90dvh] rounded-t-lg border border-subtle sm:rounded-lg'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`surface-card-header flex shrink-0 items-center justify-between gap-2 ${
            compactHeader ? 'px-2.5 py-[6px] sm:px-3.5' : 'px-3 py-2.5 sm:px-4'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            {icon}
            <h2 className="truncate text-sm font-extrabold text-primary sm:text-base">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md text-muted transition hover:bg-card-elevated hover:text-primary ${
              compactHeader ? 'min-h-[34px] min-w-[34px]' : 'min-h-[36px] min-w-[36px]'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div
          className={`min-h-0 flex-1 ${
            bodyClassName ??
            `overflow-y-auto overscroll-contain ${
              compactHeader || fullScreenMobile ? 'p-[5px] sm:p-3' : keyboardAware ? 'p-3 sm:p-4' : 'p-3 pb-5 sm:p-4'
            }`
          }`}
        >
          {children}
        </div>
        {footer && (
          <div className="surface-card-footer shrink-0 px-[5px] pt-[6px] pb-[calc(2px+env(safe-area-inset-bottom))] sm:px-4 sm:py-[6px]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
