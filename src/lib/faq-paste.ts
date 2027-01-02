import type { FaqItem } from './blog-content';

/** "Q:", "Q1.", "Question 3 -", "Sawal:" at the start of a line, and the same for an answer. */
const Q = /^(?:q(?:uestion)?|sawal)\s*\d*\s*[:.)\-–]\s*/i;
const A = /^(?:a(?:ns(?:wer)?)?|jawab)\s*\d*\s*[:.)\-–]\s*/i;
/** What a list or a document puts before a line, and the stars of bold text around it. */
const plain = (line: string) =>
  line
    .trim()
    .replace(/^(?:#{1,6}|[-*•])\s+/, '')
    .replace(/^\*\*(.*?)\*\*/, '$1')
    .trim();
const numbered = (line: string) => line.replace(/^\d+\s*[.)]\s*/, '');

/**
 * Questions and answers out of text pasted in one go. Lines that start with "Q:"
 * decide where there are any; otherwise a line that ends in "?" is a question.
 * Every line up to the next question is the answer.
 */
export function parseFaqs(text: string): FaqItem[] {
  const lines = text.split(/\r?\n/).map(plain).filter(Boolean);
  const marked = lines.some((l) => Q.test(l));
  const out: FaqItem[] = [];
  let answered = false;
  for (const line of lines) {
    const isQuestion = marked ? Q.test(line) : /\?\s*$/.test(line) && line.length <= 300;
    const last = out.at(-1);
    if (isQuestion) {
      out.push({ question: numbered(line.replace(Q, '')).trim(), answer: '' });
      answered = false;
    } else if (last) {
      // “Answer 1.” may be all there is.
      const words = answered ? line : line.replace(A, '') || line;
      last.answer = last.answer ? `${last.answer}\n${words}` : words;
      answered = true;
    }
  }
  return out
    .filter((i) => i.question)
    .map((i) => ({ question: i.question.slice(0, 300), answer: i.answer.slice(0, 3000) }));
}
