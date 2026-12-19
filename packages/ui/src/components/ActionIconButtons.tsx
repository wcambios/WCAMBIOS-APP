import { ArrowDown, ArrowUp, Copy, Pencil, Trash2 } from 'lucide-react';
import { IconButton } from './IconButton.tsx';

interface ActionBtnProps {
  onClick: () => void;
  title?: string;
  disabled?: boolean;
  className?: string;
}

/** Botón maestro reutilizable de Edición. */
export function EditIconButton({ onClick, title = 'Editar', disabled, className = '' }: ActionBtnProps) {
  return (
    <IconButton
      variant="accentSoft"
      size="xs"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={className}
    >
      <Pencil className="h-3.5 w-3.5" />
    </IconButton>
  );
}

/** Botón maestro reutilizable de Duplicación. */
export function DuplicateIconButton({ onClick, title = 'Duplicar', disabled, className = '' }: ActionBtnProps) {
  return (
    <IconButton
      variant="secondary"
      size="xs"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={className}
    >
      <Copy className="h-3.5 w-3.5" />
    </IconButton>
  );
}

/** Botón maestro reutilizable de Eliminación. */
export function DeleteIconButton({ onClick, title = 'Eliminar', disabled, className = '' }: ActionBtnProps) {
  return (
    <IconButton
      variant="dangerSoft"
      size="xs"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={className}
    >
      <Trash2 className="h-3.5 w-3.5" />
    </IconButton>
  );
}

/** Flecha ↑ reutilizable para subir elementos / capas / publicidades. */
export function MoveUpButton({ onClick, title = 'Subir', disabled, className = '' }: ActionBtnProps) {
  return (
    <IconButton
      variant="secondary"
      size="xs"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={className}
    >
      <ArrowUp className="h-3.5 w-3.5" />
    </IconButton>
  );
}

/** Flecha ↓ reutilizable para bajar elementos / capas / publicidades. */
export function MoveDownButton({ onClick, title = 'Bajar', disabled, className = '' }: ActionBtnProps) {
  return (
    <IconButton
      variant="secondary"
      size="xs"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={className}
    >
      <ArrowDown className="h-3.5 w-3.5" />
    </IconButton>
  );
}
