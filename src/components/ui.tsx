import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** A centred card for menus and dialogs. Scrolls when text is large. */
export function Panel({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose?: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>('button, input');
    first?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div ref={ref} className={`panel ${wide ? 'max-w-xl' : 'max-w-md'}`}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-xl font-extrabold tracking-wide text-cyan-100">{title}</h2>
          {onClose && (
            <button type="button" className="icon-btn -mr-2 -mt-1 shrink-0" onClick={onClose} aria-label="Close">
              <X size={22} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function Button({
  children,
  onClick,
  primary = false,
}: {
  children: ReactNode;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} className={primary ? 'btn btn-primary' : 'btn'}>
      {children}
    </button>
  );
}
