'use client';

import { useState } from 'react';
import { PasteError } from '@/lib/page-parts';
import { TASKS, type Task } from '@/lib/page-paste';
import { FormField, Section, SwitchField, btn, selectCls, textareaCls } from '../kit';
import { Dialog } from '../dialog';
import { toast } from '../toaster';
import { CheckLine, type Desk } from './desk';
import { Warn } from './shared';
import { fieldId } from './types';

/** Said after Undo, which can be undone too: something may have been written since. */
export const BEFORE_PASTE = 'The page is as it was before the paste.';
/** What a paste did to the page. */
export type PasteDone = { changes: string[]; skipped: string[]; undo: () => void };

/**
 * Help from Claude, ChatGPT or any other assistant, without one being built in:
 * the page goes out as text to copy, and the answer comes back as text to paste.
 * Nothing is sent anywhere, and nothing is live before the page is saved.
 */
export function AiTab({
  desk,
  blank,
  byline,
  copyText,
  paste,
  liveNote,
}: {
  desk: Desk;
  /** A new page with nothing in it: the paste box comes first. */
  blank: boolean;
  byline: { checked: boolean; onChange: (on: boolean) => void } | null;
  copyText: (task: Task, want: string) => string;
  paste: (text: string) => Promise<PasteDone>;
  /** When visitors get to see what a paste changed. */
  liveNote: string;
}) {
  const good = desk.ai.filter((c) => c.ok).length;
  const check = (
    <Section
      key="check"
      title={`AI check: ${good} of ${desk.ai.length}`}
      description="What makes a page easy to read, and easy for ChatGPT, Gemini and Google’s AI answers to quote."
      bodyClassName="flex flex-col gap-2 px-5 pt-2 pb-4"
    >
      <ul className="m-0 list-none divide-y divide-[#EEF2F7] p-0">
        {desk.ai.map((c) => (
          <CheckLine
            key={c.text}
            level={c.ok ? 'ok' : 'warn'}
            name={c.text}
            onFix={c.ok ? undefined : () => desk.fix(c.at)}
          >
            {c.text}
          </CheckLine>
        ))}
      </ul>
      {byline ? (
        <div id={fieldId('byline')}>
          <SwitchField
            label="Show the writer and the update date"
            help="Under the title. Readers and Google see who wrote the page and when it last changed."
            checked={byline.checked}
            onChange={byline.onChange}
          />
        </div>
      ) : null}
    </Section>
  );
  const work = (
    <PasteBox key="work" blank={blank} copyText={copyText} paste={paste} liveNote={liveNote} />
  );
  return blank ? [work, check] : [check, work];
}

function PasteBox({
  blank,
  copyText,
  paste,
  liveNote,
}: Pick<Parameters<typeof AiTab>[0], 'blank' | 'copyText' | 'paste' | 'liveNote'>) {
  const [task, setTask] = useState<Task>(blank ? 'whole' : 'fix');
  const [want, setWant] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<PasteDone | null>(null);
  const [shown, setShown] = useState('');

  async function copy() {
    const all = copyText(task, want);
    try {
      await navigator.clipboard.writeText(all);
      toast('Copied. Paste it into Claude or ChatGPT.');
    } catch {
      // The browser keeps the clipboard to itself, so the text is shown to copy by hand.
      setShown(all);
    }
  }

  async function update() {
    setBusy(true);
    setError('');
    setDone(null);
    try {
      const r = await paste(text);
      setDone(r);
      setText('');
      if (r.changes.length) toast('The page is updated here. Look it over, then save.');
    } catch (e) {
      setError(
        e instanceof PasteError
          ? e.message
          : 'This could not be read. Nothing on the page was changed.',
      );
      if (!(e instanceof PasteError)) console.error(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Let Claude or ChatGPT write it"
      description="Copy the page, give it to the assistant you use, and paste its answer here. This website itself sends nothing to them."
      bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
    >
      <div className="flex flex-col gap-3 rounded-lg bg-[#F8FAFC] p-4">
        <FormField label="1. What should it do?" htmlFor={fieldId('task')}>
          <select
            id={fieldId('task')}
            value={task}
            onChange={(e) => setTask(e.target.value as Task)}
            className={selectCls}
          >
            {TASKS.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField
          label={task === 'own' ? 'Your own words' : 'Your own words, optional'}
          htmlFor={fieldId('want')}
        >
          <textarea
            id={fieldId('want')}
            rows={2}
            value={want}
            maxLength={4000}
            placeholder={
              blank
                ? 'A page about SEO for dentists in Lahore, with our monthly packages'
                : 'Make the first part shorter and add a table of prices'
            }
            onChange={(e) => setWant(e.target.value)}
            className={textareaCls}
          />
        </FormField>
        <button
          type="button"
          className={`${btn.secondary} self-start`}
          disabled={task === 'own' && !want.trim()}
          onClick={copy}
        >
          Copy page with instructions
        </button>
      </div>

      <FormField
        label="2. Paste the answer here"
        htmlFor={fieldId('paste')}
        help="JSON, HTML code, plain text with # headings, or schema."
      >
        <textarea
          id={fieldId('paste')}
          rows={8}
          value={text}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
          }}
          className={`${textareaCls} font-mono text-[12.5px]`}
        />
      </FormField>
      {error ? (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        className={`${btn.primary} self-start`}
        disabled={busy || !text.trim()}
        onClick={update}
      >
        {busy ? 'Reading…' : 'Update the page'}
      </button>

      {done ? (
        <div role="status" className="rounded-lg border border-[#E2E8F0] p-4 text-[13.5px]">
          {done.changes.length ? (
            <>
              <div className="flex items-start gap-3">
                <p className="m-0 flex-1 font-semibold text-[#062347]">What changed</p>
                <button
                  type="button"
                  className={btn.secondary}
                  onClick={() => {
                    done.undo();
                    setDone(null);
                  }}
                >
                  Undo
                </button>
              </div>
              <ul className="m-0 mt-1 list-disc pl-5 break-words">
                {done.changes.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
              <p className="mt-2 mb-0 text-[#64748B]">{liveNote}</p>
            </>
          ) : (
            <p className="m-0">Nothing changed: the page says the same already.</p>
          )}
          {done.skipped.length ? (
            <Warn>Left out: {done.skipped.slice(0, 25).join('; ')}.</Warn>
          ) : null}
        </div>
      ) : null}

      {shown ? (
        <Dialog
          title="Copy this text"
          body="The browser did not allow copying by itself. Select all of it and copy."
          width={720}
          onCancel={() => setShown('')}
          footer={
            <button type="button" className={btn.secondary} onClick={() => setShown('')}>
              Close
            </button>
          }
        >
          <textarea
            readOnly
            rows={14}
            value={shown}
            aria-label="Page with instructions"
            onFocus={(e) => e.target.select()}
            className={`${textareaCls} font-mono text-[12px]`}
          />
        </Dialog>
      ) : null}
    </Section>
  );
}
