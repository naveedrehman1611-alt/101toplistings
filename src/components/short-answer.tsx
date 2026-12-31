import { InlineMarkdown } from '@/components/markdown';
import type { ShortAnswer } from '@/lib/custom-page';

/** The page's main question with its answer, in a box under the title. */
export function ShortAnswerBox({ answer, part }: { answer: ShortAnswer; part?: string }) {
  if (!answer.question && !answer.answer) return null;
  return (
    <section
      {...(part ? { 'data-part': part } : {})}
      aria-labelledby={answer.question ? 'short-answer' : undefined}
      className="surface-card border-l-primary-container mb-10 border-l-4 p-5 sm:p-6"
    >
      {answer.question ? (
        <h2 id="short-answer" className="font-display m-0 text-xl font-bold text-[var(--text)]">
          {answer.question}
        </h2>
      ) : null}
      {answer.answer ? (
        <p className="m-0 mt-2 leading-relaxed text-[var(--text)]">
          <InlineMarkdown text={answer.answer} />
        </p>
      ) : null}
    </section>
  );
}
