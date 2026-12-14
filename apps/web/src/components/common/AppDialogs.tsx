'use client';

import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { HelpCircle, PencilLine, Trash2 } from 'lucide-react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import Button from '@/components/common/Button';
import { getInstituteTheme } from '@/lib/get-institute-theme';

export type ConfirmOptions = { title: string; message: string; confirmLabel?: string; cancelLabel?: string; destructive?: boolean };
export type PromptOptions = { title: string; message: string; label: string; confirmLabel?: string; cancelLabel?: string; defaultValue?: string; maxLength?: number };

type Request =
  | ({ kind: 'confirm'; resolve: (value: boolean) => void } & ConfirmOptions)
  | ({ kind: 'prompt'; resolve: (value: string | null) => void } & PromptOptions);

let queue: (Request & { id: number })[] = [];
let nextId = 0;
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const current = () => queue[0] ?? null;

/** In-app replacement for window.confirm. Resolves true only when the action button is chosen. */
export function appConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise(resolve => { queue = [...queue, { ...options, kind: 'confirm', resolve, id: ++nextId }]; publish(); });
}

/** In-app replacement for window.prompt. Resolves null on cancel, otherwise the entered text (may be empty). */
export function appPrompt(options: PromptOptions): Promise<string | null> {
  return new Promise(resolve => { queue = [...queue, { ...options, kind: 'prompt', resolve, id: ++nextId }]; publish(); });
}

function DialogView({ request }: { request: Request & { id: number } }) {
  const pathname = usePathname();
  const code = pathname?.split('/')[1]?.toLowerCase() || '';
  const institute = ['ics', 'ibe', 'ite'].includes(code) ? code : (typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('institute') || '');
  const theme = getInstituteTheme(institute || 'ics');
  const [value, setValue] = useState(request.kind === 'prompt' ? request.defaultValue ?? '' : '');
  const destructive = request.kind === 'confirm' && request.destructive;

  const settle = useCallback((accepted: boolean, text = '') => {
    if (current()?.id !== request.id) return;
    queue = queue.slice(1);
    publish();
    if (request.kind === 'confirm') request.resolve(accepted);
    else request.resolve(accepted ? text : null);
  }, [request]);
  const cancel = useCallback(() => settle(false), [settle]);

  // Capture first so Escape closes only this dialog, not a modal underneath it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); cancel(); } };
    window.addEventListener('keydown', onKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey, true); document.body.style.overflow = overflow; };
  }, [cancel]);

  const Icon = request.kind === 'prompt' ? PencilLine : destructive ? Trash2 : HelpCircle;
  const icon: ReactNode = (
    <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl" style={{ backgroundColor: destructive ? '#DC26261F' : `${theme.colors.primary}1F`, color: destructive ? '#DC2626' : theme.colors.primary }}>
      <Icon className="h-5 w-5" aria-hidden="true" />
    </span>
  );
  const actionStyle = destructive
    ? 'bg-red-600 text-white hover:bg-red-700'
    : 'text-[#161616] hover:brightness-95';

  const submit = (event: FormEvent) => { event.preventDefault(); settle(true, value); };

  return (
    <div className="relative z-[10000] [&_[role=dialog]]:max-h-[85dvh] [&_[role=dialog]]:overflow-y-auto [&_[id=confirm-dialog-description]]:whitespace-pre-line [&_[id=confirm-dialog-description]]:text-sm" data-institute={theme.code}>
      <ConfirmDialog title={request.title} description={request.message} onClose={cancel} icon={icon}>
        <form onSubmit={submit} noValidate>
          {request.kind === 'prompt' && (
            <label className="mb-5 block text-sm font-medium">
              {request.label}
              <input
                value={value}
                maxLength={request.maxLength}
                onChange={event => setValue(event.target.value)}
                autoComplete="off"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-transparent focus:ring-2 dark:border-white/15 dark:bg-[#141721] dark:text-[#F1F5F9]"
                style={{ ['--tw-ring-color' as string]: theme.colors.primary }}
              />
            </label>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" theme={theme} variant="secondary" onClick={cancel}>{request.cancelLabel || 'Cancel'}</Button>
            <button
              type="submit"
              className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition active:scale-[0.97] ${actionStyle}`}
              style={destructive ? undefined : { backgroundColor: theme.colors.primary, color: theme.code === 'ite' ? '#FFFFFF' : '#161616' }}
            >
              {request.confirmLabel || 'Continue'}
            </button>
          </div>
        </form>
      </ConfirmDialog>
    </div>
  );
}

/** Mounted once in the root layout; every page and role shares it. */
export default function AppDialogHost() {
  const request = useSyncExternalStore(subscribe, current, () => null);
  if (!request || typeof document === 'undefined') return null;
  return createPortal(<DialogView key={request.id} request={request} />, document.body);
}
