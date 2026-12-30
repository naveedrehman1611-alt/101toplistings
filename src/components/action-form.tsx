'use client';

import { useActionState, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import type { FormState } from '@/lib/public-actions';
import { FormGuard } from './form-guard';

/**
 * A form for a server action that answers with an error instead of redirecting.
 * React empties a form after its action, so what was typed is put back: nobody
 * loses a long message to a wrong email address.
 */
export function ActionForm({
  action,
  className,
  children,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  className?: string;
  children: ReactNode;
}) {
  const [state, run] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  const typed = useRef<FormData>(null);

  useLayoutEffect(() => {
    if (!state.error || !form.current || !typed.current) return;
    for (const el of form.current.elements) {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
        if (el instanceof HTMLSelectElement) el.value = String(typed.current.get(el.name) ?? '');
        continue;
      }
      if (!el.name || el.type === 'hidden') continue;
      if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
        el.checked = typed.current.getAll(el.name).includes(el.value);
      } else {
        el.value = String(typed.current.get(el.name) ?? '');
      }
    }
  }, [state]);

  return (
    <form
      ref={form}
      action={run}
      onSubmit={(e) => {
        typed.current = new FormData(e.currentTarget);
      }}
      className={className}
    >
      {state.error ? (
        <p
          role="alert"
          className="border-error/30 bg-error-container/40 text-on-error-container rounded-xl border px-4 py-3 text-sm"
        >
          {state.error}
        </p>
      ) : null}
      {children}
      <FormGuard />
    </form>
  );
}

/** Off while the form is being sent, so a second press cannot send it twice. */
export function SubmitButton({ className, children }: { className: string; children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`${className} disabled:cursor-wait disabled:opacity-60`}
    >
      {children}
    </button>
  );
}
