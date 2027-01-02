'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DEFAULT_RULES, RULE_LIMITS, RULE_SWITCHES, type SeoRules } from '@/lib/seo-rules';
import { saveSeoRules } from '@/lib/seo-page-actions';
import { FormField, Section, SwitchField, btn, inputCls, rowAct, textareaCls } from '../kit';
import { useLeaveGuard } from '../leave-guard';
import { toast } from '../toaster';

const noted = (r: SeoRules) => r.notes.filter((n) => n.says.trim());

/** The limits every page is checked against, and what Google says now, for whoever writes. */
export function RulesForm({ rules, admin }: { rules: SeoRules; admin: boolean }) {
  const router = useRouter();
  const [now, setNow] = useState(rules);
  /** A limit while it is typed: it may be empty for a moment. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dirty = JSON.stringify(now) !== JSON.stringify(rules) || Object.keys(typed).length > 0;
  const leave = useLeaveGuard(dirty, () => {
    setNow(rules);
    setTyped({});
  });

  async function save() {
    const wrong = RULE_LIMITS.find(([key, , min, max]) => {
      const n = Number(typed[key] ?? now[key]);
      return (typed[key] ?? 'x') === '' || !Number.isInteger(n) || n < min || n > max;
    });
    if (wrong) {
      setError(`${wrong[1]}: write a whole number from ${wrong[2]} to ${wrong[3]}.`);
      return;
    }
    setBusy(true);
    setError('');
    const next: SeoRules = {
      ...now,
      ...Object.fromEntries(Object.entries(typed).map(([k, v]) => [k, Number(v)])),
      notes: noted(now),
    };
    const r = await saveSeoRules(next).catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      setError(r?.error ?? 'The rules could not be saved. Try again.');
      return;
    }
    setNow(next);
    setTyped({});
    setWriting(false);
    toast(r.message);
    router.refresh();
  }
  const note = (i: number, patch: Partial<SeoRules['notes'][number]>) =>
    setNow((r) => ({ ...r, notes: r.notes.map((n, k) => (k === i ? { ...n, ...patch } : n)) }));

  return (
    <div className="flex flex-col gap-4">
      <Section
        title="What Google says now"
        description="For everybody who writes on this website. Google changes its advice, so look at the source before you rely on a line."
        aside={
          admin ? (
            <button type="button" className={btn.secondary} onClick={() => setWriting(!writing)}>
              {writing ? 'Done writing' : 'Change the list'}
            </button>
          ) : null
        }
        bodyClassName="px-5 pt-2 pb-4"
      >
        <ul className="m-0 list-none divide-y divide-[#EEF2F7] p-0">
          {now.notes.map((n, i) =>
            writing ? (
              <li key={i} className="grid gap-3 py-4 sm:grid-cols-2">
                {(
                  [
                    ['says', 'What Google says'],
                    ['means', 'What it means for us'],
                  ] as const
                ).map(([k, name]) => (
                  <FormField key={k} label={name} htmlFor={`rule-${i}-${k}`}>
                    <textarea
                      id={`rule-${i}-${k}`}
                      rows={3}
                      maxLength={600}
                      value={n[k]}
                      onChange={(e) => note(i, { [k]: e.target.value })}
                      className={textareaCls}
                    />
                  </FormField>
                ))}
                {(
                  [
                    ['source', 'Source', 120],
                    ['url', 'Its address', 500],
                  ] as const
                ).map(([k, name, max]) => (
                  <FormField key={k} label={name} htmlFor={`rule-${i}-${k}`}>
                    <input
                      id={`rule-${i}-${k}`}
                      maxLength={max}
                      value={n[k]}
                      onChange={(e) => note(i, { [k]: e.target.value })}
                      className={inputCls}
                    />
                  </FormField>
                ))}
                <button
                  type="button"
                  className={`${rowAct.bad} justify-self-start`}
                  onClick={() =>
                    setNow((r) => ({ ...r, notes: r.notes.filter((_, k) => k !== i) }))
                  }
                >
                  Remove this line
                </button>
              </li>
            ) : (
              <li key={i} className="py-3 text-[13.5px]">
                <p className="m-0 font-semibold text-[#062347]">{n.says}</p>
                <p className="m-0 mt-0.5 text-[#334155]">{n.means}</p>
                {n.url ? (
                  <a
                    href={n.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[12.5px] font-semibold text-[#1884E7]"
                  >
                    {n.source || n.url} ↗
                  </a>
                ) : n.source ? (
                  <span className="text-[12.5px] text-[#64748B]">{n.source}</span>
                ) : null}
              </li>
            ),
          )}
        </ul>
        {writing ? (
          <button
            type="button"
            className={btn.secondary}
            disabled={now.notes.length >= 50}
            onClick={() =>
              setNow((r) => ({
                ...r,
                notes: [...r.notes, { says: '', means: '', source: '', url: '' }],
              }))
            }
          >
            + Add a line
          </button>
        ) : null}
      </Section>

      <fieldset disabled={!admin} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <Section
          title="Our limits"
          description="Google names no number. These are ours, and every page is checked against them as soon as they are saved."
        >
          {RULE_LIMITS.map(([key, name, min, max]) => (
            <FormField
              key={key}
              label={name}
              htmlFor={`limit-${key}`}
              help={`${min} to ${max}. At first it was ${DEFAULT_RULES[key]}.`}
            >
              <input
                id={`limit-${key}`}
                type="number"
                min={min}
                max={max}
                step={1}
                value={typed[key] ?? now[key]}
                onChange={(e) => setTyped((t) => ({ ...t, [key]: e.target.value }))}
                className={inputCls}
              />
            </FormField>
          ))}
        </Section>
        <Section title="What is checked" bodyClassName="grid gap-x-8 px-5 pt-3 pb-4 sm:grid-cols-2">
          {RULE_SWITCHES.map(([key, name]) => (
            <SwitchField
              key={key}
              label={name}
              full={false}
              checked={now.on[key]}
              disabled={!admin}
              onChange={(on) => setNow((r) => ({ ...r, on: { ...r.on, [key]: on } }))}
            />
          ))}
        </Section>
      </fieldset>

      {admin ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btn.primary} disabled={busy || !dirty} onClick={save}>
            {busy ? 'Saving…' : 'Save the rules'}
          </button>
          {error ? (
            <p role="alert" className="m-0 text-[13px] font-semibold text-[#B91C1C]">
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="m-0 text-[13px] text-[#64748B]">Only an admin can change these.</p>
      )}
      {leave}
    </div>
  );
}
