'use client';

import { useState } from 'react';
import type { FaqItem } from '@/lib/blog-content';
import type { ShortAnswer } from '@/lib/custom-page';
import { parseFaqs } from '@/lib/faq-paste';
import { Dialog } from '../dialog';
import { FormField, Section, btn, inputCls, rowAct, textareaCls } from '../kit';
import { toast } from '../toaster';
import { fieldId, type TabProps } from './types';

const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
export const sameQuestion = (q: string) =>
  q
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The short answer, and the questions of every FAQ block of the page. */
export function FaqsTab({ page, change, editor }: TabProps) {
  const [paste, setPaste] = useState<number | 'new' | null>(null);
  const answer = page.short_answer;
  const sections = page.content.content.flatMap((b, at) =>
    b.type === 'faq'
      ? [
          {
            at,
            heading: String(b.attrs?.heading ?? ''),
            items: (b.attrs?.items as FaqItem[] | undefined) ?? [],
            hidden: b.attrs?.hidden === true,
          },
        ]
      : [],
  );
  const total = sections.reduce((n, s) => n + s.items.length, 0);
  const counts = new Map<string, number>();
  for (const q of [answer.question, ...sections.flatMap((s) => s.items.map((i) => i.question))]) {
    if (sameQuestion(q)) counts.set(sameQuestion(q), (counts.get(sameQuestion(q)) ?? 0) + 1);
  }
  const twice = (q: string) => (counts.get(sameQuestion(q)) ?? 0) > 1;

  function add(at: number | 'new', items: FaqItem[]) {
    const section = sections.find((s) => s.at === at);
    if (section) {
      const kept = section.items.filter((i) => i.question.trim() || i.answer.trim());
      editor.current?.setBlock(section.at, { items: [...kept, ...items] });
    } else {
      editor.current?.addBlock({ type: 'faq', attrs: { heading: 'FAQs', items } });
    }
  }

  return (
    <>
      <ShortAnswerFields answer={answer} onChange={(short_answer) => change({ short_answer })} />

      <Section
        title="FAQ sections"
        description={`${total} question${total === 1 ? '' : 's'} in ${sections.length} section${sections.length === 1 ? '' : 's'}. Add as many as you like. Where a section stands on the page is set in the Content tab.`}
        bodyClassName="flex flex-col gap-5 px-5 pt-[18px] pb-5"
      >
        {sections.map((s, n) => {
          return (
            <FaqSection
              key={n}
              n={n}
              id={fieldId(`faq-${s.at}`)}
              heading={s.heading}
              items={s.items}
              hidden={s.hidden}
              twice={twice}
              onHeading={(heading) => editor.current?.setBlock(s.at, { heading })}
              onItems={(items) => editor.current?.setBlock(s.at, { items })}
              onRemove={() => {
                editor.current?.removeBlock(s.at);
                toast('FAQ section removed.', { undo: () => editor.current?.undo() });
              }}
              onPaste={() => setPaste(s.at)}
            />
          );
        })}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btn.primary}
            onClick={() => add('new', [{ question: '', answer: '' }])}
          >
            + Add FAQ section
          </button>
          {sections.length ? null : (
            <button type="button" className={btn.secondary} onClick={() => setPaste('new')}>
              Paste many questions
            </button>
          )}
        </div>
      </Section>
      {paste !== null ? (
        <PasteDialog
          onCancel={() => setPaste(null)}
          onAdd={(items) => {
            add(paste, items);
            setPaste(null);
            toast(`Added ${items.length} question${items.length === 1 ? '' : 's'}.`);
          }}
        />
      ) : null}
    </>
  );
}

/** The page's main question and a direct answer to it. */
export function ShortAnswerFields({
  answer,
  onChange,
}: {
  answer: ShortAnswer;
  onChange: (a: ShortAnswer) => void;
}) {
  return (
    <Section
      title="Short answer at the top"
      description="The one question this page answers, and a direct answer to it. It stands at the start of the page, so a visitor finds it at once, and so do Google and AI tools."
      bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
    >
      <FormField label="Main question" htmlFor={fieldId('question')}>
        <input
          id={fieldId('question')}
          value={answer.question}
          maxLength={300}
          placeholder="What is a restaurants directory?"
          onChange={(e) => onChange({ ...answer, question: e.target.value })}
          className={inputCls}
        />
      </FormField>
      <FormField
        label="Short answer"
        htmlFor={fieldId('answer')}
        counter={
          answer.answer ? (
            <span className="text-[#64748B]">{words(answer.answer)} words (15 to 60 is best)</span>
          ) : null
        }
      >
        <textarea
          id={fieldId('answer')}
          rows={3}
          value={answer.answer}
          maxLength={2000}
          onChange={(e) => onChange({ ...answer, answer: e.target.value })}
          className={textareaCls}
        />
      </FormField>
    </Section>
  );
}

/** One FAQ section with its questions. */
export function FaqSection({
  n,
  id,
  heading,
  items,
  hidden,
  twice,
  onHeading,
  onItems: set,
  onRemove,
  onPaste,
}: {
  /** Its place among the page's FAQ sections, from 0. */
  n: number;
  id: string;
  heading: string;
  items: FaqItem[];
  hidden: boolean;
  /** Whether a question stands on the page more than once. */
  twice: (question: string) => boolean;
  onHeading: (heading: string) => void;
  onItems: (items: FaqItem[]) => void;
  onRemove: () => void;
  onPaste: () => void;
}) {
  const edit = (i: number, p: Partial<FaqItem>) =>
    set(items.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const move = (i: number, to: number) => {
    const next = [...items];
    [next[i], next[to]] = [next[to], next[i]];
    set(next);
  };
  return (
    <div id={id} className="flex flex-col gap-3 rounded-lg border border-[#E2E8F0] p-4">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <FormField
            label={`Section ${n + 1}: heading${hidden ? ' (hidden on the page)' : ''}`}
            htmlFor={`faq-h-${n}`}
          >
            <input
              id={`faq-h-${n}`}
              value={heading}
              maxLength={160}
              placeholder="FAQs about restaurants"
              onChange={(e) => onHeading(e.target.value)}
              className={inputCls}
            />
          </FormField>
        </div>
        <button type="button" className={rowAct.bad} onClick={onRemove}>
          Remove section
        </button>
      </div>

      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {items.map((x, i) => (
          <li key={i} className="rounded-lg bg-[#F8FAFC] p-3">
            <div className="mb-1.5 flex items-center gap-1 text-[12.5px] font-semibold text-[#475569]">
              Question {i + 1}
              <span className="ml-auto flex">
                <button
                  type="button"
                  aria-label={`Move question ${i + 1} up`}
                  disabled={i === 0}
                  className={rowAct.base}
                  onClick={() => move(i, i - 1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Move question ${i + 1} down`}
                  disabled={i === items.length - 1}
                  className={rowAct.base}
                  onClick={() => move(i, i + 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Remove question ${i + 1}`}
                  className={rowAct.bad}
                  onClick={() =>
                    items.length > 1 ? set(items.filter((_, k) => k !== i)) : onRemove()
                  }
                >
                  ✕
                </button>
              </span>
            </div>
            <input
              aria-label={`Question ${i + 1} of section ${n + 1}`}
              value={x.question}
              maxLength={300}
              placeholder="Question"
              onChange={(e) => edit(i, { question: e.target.value })}
              className={inputCls}
            />
            <textarea
              aria-label={`Answer ${i + 1} of section ${n + 1}`}
              rows={2}
              value={x.answer}
              maxLength={3000}
              placeholder="Answer"
              onChange={(e) => edit(i, { answer: e.target.value })}
              className={`${textareaCls} mt-1.5`}
            />
            {twice(x.question) ? (
              <Warn>This question is on the page twice. Keep one of them.</Warn>
            ) : !x.question.trim() !== !x.answer.trim() ? (
              <Warn>
                {x.question.trim() ? 'No answer yet' : 'No question yet'}, so it is left off the
                page.
              </Warn>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btn.secondary}
          onClick={() => set([...items, { question: '', answer: '' }])}
        >
          + Add question
        </button>
        <button type="button" className={btn.secondary} onClick={onPaste}>
          Paste many questions
        </button>
      </div>
    </div>
  );
}

export function Warn({ children }: { children: React.ReactNode }) {
  return (
    <p className="m-0 mt-1.5 rounded-md bg-[#FFFBEB] px-2.5 py-1.5 text-[12.5px] text-[#92400E]">
      {children}
    </p>
  );
}

export function PasteDialog({
  onAdd,
  onCancel,
}: {
  onAdd: (items: FaqItem[]) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState('');
  const items = parseFaqs(text);
  const half = items.filter((i) => !i.answer).length;
  return (
    <Dialog
      title="Paste many questions"
      body="Paste questions and answers together. A line that ends in “?” is a question and the lines under it are its answer. Lines that start with Q: and A: work too."
      width={640}
      onCancel={onCancel}
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className={btn.primary}
            disabled={!items.length}
            onClick={() => onAdd(items)}
          >
            {items.length ? `Add ${items.length} question${items.length === 1 ? '' : 's'}` : 'Add'}
          </button>
        </>
      }
    >
      <textarea
        autoFocus
        aria-label="Questions and answers"
        rows={12}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          'Is a basic listing free?\nYes, it is free and has no end date.\n\nHow long does it take?\nMost listings are checked in one day.'
        }
        className={textareaCls}
      />
      <p role="status" className="m-0 text-[13px] text-[#64748B]">
        {items.length
          ? `${items.length} found${half ? `, ${half} without an answer` : ''}.`
          : text.trim()
            ? 'No question found yet. End each question with “?”.'
            : ''}
      </p>
    </Dialog>
  );
}
