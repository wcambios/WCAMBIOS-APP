import { X } from 'lucide-react';
import { forwardRef, type TextareaHTMLAttributes } from 'react';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  highlighted?: boolean;
  onClear?: () => void;
}

/** Área de texto base unificada con tokens Claro/Oscuro y botón opcional de limpieza (`X`). */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { highlighted = false, onClear, className = '', value, disabled, ...rest },
  ref,
) {
  const hasValue = value !== undefined && value !== null && String(value).length > 0;

  return (
    <div className="relative w-full">
      <textarea
        ref={ref}
        value={value}
        disabled={disabled}
        {...rest}
        className={`w-full rounded-md border bg-input px-2.5 py-2 text-primary placeholder:text-muted/60 focus:border-blue-500 focus:outline-none disabled:opacity-50 ${
          onClear ? 'pr-8' : ''
        } ${highlighted ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-subtle'} ${className}`}
      />
      {onClear && hasValue && !disabled ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Limpiar texto"
          title="Borrar todo"
          className="absolute top-1.5 right-1.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-muted transition hover:bg-card-elevated hover:text-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
});
