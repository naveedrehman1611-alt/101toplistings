'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { FieldErrors } from '@/lib/listing-rules';

/** The messages under the fields, by field name. */
export const ErrorsContext = createContext<FieldErrors>({});

export const inputCls =
  'h-10 w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-hidden focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 disabled:opacity-60 aria-invalid:border-error';

/** One numbered section: two columns from 640px, one below. */
export function FormCard({
  number,
  title,
  description,
  children,
}: {
  number: number;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`section-${number}`} className="surface-card">
      <div className="flex items-start gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
        <span
          aria-hidden
          className="bg-brand-50 text-primary-container flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold"
        >
          {number}
        </span>
        <div className="min-w-0">
          <h2 id={`section-${number}`} className="font-title-md text-on-surface m-0 font-semibold">
            {title}
          </h2>
          {description ? (
            <p className="m-0 mt-0.5 text-[13px] text-[var(--text-muted)]">{description}</p>
          ) : null}
        </div>
      </div>
      <div className="grid gap-x-5 gap-y-4 p-4 sm:grid-cols-2 sm:p-5">{children}</div>
    </section>
  );
}

/** Props that tie a control to its message and hint. */
export function useFieldProps(name: string, id: string, hint?: ReactNode) {
  const error = useContext(ErrorsContext)[name];
  return {
    'aria-invalid': error ? (true as const) : undefined,
    'aria-describedby':
      [error ? `${id}-error` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined,
  };
}

/** Label, control, hint and the message under it. `group` when it holds several controls. */
export function Field({
  name,
  id = `f-${name}`,
  label,
  required,
  hint,
  counter,
  full,
  group,
  children,
}: {
  name: string;
  id?: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  counter?: ReactNode;
  full?: boolean;
  group?: boolean;
  children: ReactNode;
}) {
  const error = useContext(ErrorsContext)[name];
  const Label = group ? 'span' : 'label';
  return (
    <div
      data-field={name}
      role={group ? 'group' : undefined}
      aria-labelledby={group ? `${id}-label` : undefined}
      className={`flex min-w-0 scroll-mt-24 flex-col gap-1.5 ${full ? 'sm:col-span-2' : ''}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <Label
          id={`${id}-label`}
          {...(group ? {} : { htmlFor: id })}
          className="text-sm font-medium"
        >
          {label}
          {required ? (
            <>
              <span aria-hidden className="text-error">
                {' '}
                *
              </span>
              <span className="sr-only"> (required)</span>
            </>
          ) : null}
        </Label>
        {counter}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-error m-0 text-[13px] font-medium">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className="m-0 text-xs text-[var(--text-muted)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** A plain text field. */
export function TextField({
  name,
  label,
  required,
  hint,
  full,
  defaultValue,
  ...rest
}: {
  name: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  full?: boolean;
  defaultValue?: string | number | null;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'defaultValue' | 'name' | 'id'>) {
  const id = `f-${name}`;
  const aria = useFieldProps(name, id, hint);
  return (
    <Field name={name} label={label} required={required} hint={hint} full={full}>
      <input
        id={id}
        name={name}
        aria-required={required}
        className={inputCls}
        {...aria}
        {...rest}
        {...(rest.value === undefined ? { defaultValue: defaultValue ?? '' } : {})}
      />
    </Field>
  );
}

/** Tells the form that something changed when no input of its own did (a chip or photo removed). */
export function touch(el: Element) {
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
