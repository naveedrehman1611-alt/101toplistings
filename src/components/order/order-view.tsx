'use client';

import Link from 'next/link';
import {
  createContext,
  startTransition,
  useActionState,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Icon } from '@/components/icon';
import { FormGuard } from '@/components/form-guard';
import { sendEvent } from '@/lib/analytics';
import {
  estimate,
  orderMessage,
  paymentLine,
  priceText,
  type OrderCard,
  type OrderExtra,
} from '@/lib/order';
import { submitOrder, type OrderState } from '@/lib/public-actions';
import { whatsappHref } from '@/lib/whatsapp';

/**
 * The order page's working parts. They share one state, because the message is
 * written from the choices and the same message leaves by three doors: the box
 * in the hero, the "How should we talk?" section and the bar on phones.
 */

export type OrderProps = {
  brand: string;
  service: { slug: string; name: string; path: string };
  /** Null on the help page. */
  card: (OrderCard & { slug: string; points: string[] }) | null;
  extras: OrderExtra[];
  whatsapp: string;
  email: string;
};

type Sent = { by: 'whatsapp' } | { by: 'email'; email: string; name: string; note: string };

type Shared = OrderProps & {
  skipped: string[];
  toggle: (point: string) => void;
  chosen: OrderExtra[];
  toggleExtra: (name: string) => void;
  need: string;
  setNeed: (v: string) => void;
  business: string;
  setBusiness: (v: string) => void;
  name: string;
  setName: (v: string) => void;
  message: string;
  chat: string;
  openChat: (e: React.MouseEvent) => void;
  goToEmail: () => void;
  problem: string;
  sent: Sent | null;
  setSent: (s: Sent | null) => void;
  emailWanted: number;
};

const Order = createContext<Shared | null>(null);

function useOrder(): Shared {
  const order = useContext(Order);
  if (!order) throw new Error('The order parts must be inside <OrderProvider>.');
  return order;
}

const EMAIL_ID = 'order-email';
const NEED_ID = 'order-need';

export function OrderProvider({ children, ...props }: OrderProps & { children: ReactNode }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [extraNames, setExtraNames] = useState<string[]>([]);
  const [need, setNeed] = useState('');
  const [business, setBusiness] = useState('');
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const [sent, setSent] = useState<Sent | null>(null);
  // Counts requests to jump to the email box, so each one moves the focus.
  const [emailWanted, setEmailWanted] = useState(0);

  const flip = (list: string[], v: string) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
  const chosen = props.extras.filter((e) => extraNames.includes(e.name));
  const message = orderMessage({
    brand: props.brand,
    service: props.service.name,
    card: props.card,
    skipped,
    extras: chosen,
    need: need.trim(),
    business: business.trim(),
    name: name.trim(),
  });

  const value: Shared = {
    ...props,
    skipped,
    toggle: (point) => setSkipped((s) => flip(s, point)),
    chosen,
    toggleExtra: (extra) => setExtraNames((s) => flip(s, extra)),
    need,
    setNeed: (v) => {
      setNeed(v);
      if (v.trim()) setProblem('');
    },
    business,
    setBusiness,
    name,
    setName,
    message,
    chat: whatsappHref(props.whatsapp, message),
    openChat: (e) => {
      if (!props.card && !need.trim()) {
        e.preventDefault();
        setProblem('Please write the problem in one line, so we can help.');
        document.getElementById(NEED_ID)?.focus();
        return;
      }
      sendEvent('generate_lead', { form: 'order', method: 'whatsapp', plan: props.card?.slug });
      // After the click, so the link has opened WhatsApp before it goes away.
      setTimeout(() => setSent({ by: 'whatsapp' }), 300);
    },
    goToEmail: () => {
      setSent(null);
      setEmailWanted((n) => n + 1);
    },
    problem,
    sent,
    setSent,
    emailWanted,
  };
  return <Order.Provider value={value}>{children}</Order.Provider>;
}

const BTN =
  'font-display inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2';
const INPUT =
  'mt-1.5 block w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 text-base outline-hidden transition-colors hover:border-brand-300 focus:border-primary-container focus:ring-4 focus:ring-primary-container/20';

function WhatsAppLink({ className = '', children }: { className?: string; children: ReactNode }) {
  const { chat, openChat } = useOrder();
  return (
    <a
      href={chat}
      target="_blank"
      rel="noopener noreferrer"
      onClick={openChat}
      className={`${BTN} text-on-surface focus-visible:outline-primary-container bg-[#25D366] hover:bg-[#1fb855] ${className}`}
    >
      <Icon name="chat" size={18} />
      {children}
    </a>
  );
}

function EmailJump({ className, children }: { className: string; children: ReactNode }) {
  const { goToEmail } = useOrder();
  return (
    <a
      href={`#${EMAIL_ID}`}
      onClick={(e) => {
        e.preventDefault();
        goToEmail();
      }}
      className={`${BTN} ${className}`}
    >
      <Icon name="mail" size={18} />
      {children}
    </a>
  );
}

/** The white box on the right of the hero. */
export function OrderHeroBox() {
  const { sent } = useOrder();
  if (sent) return null;
  return (
    <div className="w-full rounded-2xl bg-white p-6 shadow-xl lg:w-[340px]">
      <p className="font-display text-on-surface text-lg leading-snug font-extrabold">
        Ready to ask? It takes a minute.
      </p>
      <div className="mt-4 grid gap-3">
        <WhatsAppLink>Send on WhatsApp</WhatsAppLink>
        <EmailJump className="border-border-subtle text-on-surface hover:bg-ink-50 focus-visible:outline-primary-container border bg-white">
          Send by email
        </EmailJump>
      </div>
    </div>
  );
}

function Tick({
  checked,
  onChange,
  name,
  value,
  children,
  end,
}: {
  checked: boolean;
  onChange: () => void;
  name: string;
  value: string;
  children: ReactNode;
  end?: ReactNode;
}) {
  return (
    <label className="has-[:checked]:border-primary-container has-[:checked]:bg-brand-50 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] bg-white px-4 py-3 text-sm transition-colors">
      <input
        type="checkbox"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="accent-primary-container mt-0.5 size-4 shrink-0"
      />
      <span className={`min-w-0 flex-1 wrap-break-word ${checked ? '' : 'text-secondary'}`}>
        {children}
      </span>
      {end ? <span className="text-on-surface shrink-0 font-bold">{end}</span> : null}
    </label>
  );
}

const H2 = 'font-display text-on-surface text-xl leading-snug font-extrabold';
const HINT = 'mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]';

/** The choices and the ways to send them, or the thank-you once sent. */
export function OrderForm({ aside }: { aside: ReactNode }) {
  const o = useOrder();
  const [state, run, pending] = useActionState<OrderState, FormData>(submitOrder, {
    status: 'idle',
  });
  const { setSent, emailWanted } = o;

  useEffect(() => {
    if (state.status !== 'sent') return;
    sendEvent('generate_lead', { form: 'order', method: 'email' });
    setSent({ by: 'email', email: state.email, name: state.name, note: state.note });
  }, [state, setSent]);

  useEffect(() => {
    if (!emailWanted) return;
    const input = document.getElementById(EMAIL_ID);
    input?.scrollIntoView({ block: 'center' });
    input?.focus({ preventScroll: true });
  }, [emailWanted]);

  // Read from the action's state too: without JavaScript it comes back in the page itself.
  const sent: Sent | null = o.sent ?? (state.status === 'sent' ? { by: 'email', ...state } : null);
  if (sent) return <Done sent={sent} />;

  const total = o.card ? estimate(o.card, o.chosen) : null;
  return (
    <div className="container-page grid items-start gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:py-14">
      <form
        action={run}
        // Sent by hand, because React would clear the ticks after a form action.
        onSubmit={(e) => {
          e.preventDefault();
          if (pending) return;
          const fd = new FormData(e.currentTarget);
          startTransition(() => run(fd));
        }}
        className="grid min-w-0 gap-10"
      >
        <input type="hidden" name="service" value={o.service.slug} />
        {o.card ? (
          <>
            <input type="hidden" name="plan" value={o.card.slug} />
            <input type="hidden" name="seen" value={priceText(o.card)} />
          </>
        ) : null}

        {o.card && o.card.points.length ? (
          <section aria-labelledby="order-points">
            <h2 id="order-points" className={H2}>
              What do you need?
            </h2>
            <p className={HINT}>
              All of this is included. Untick what you don’t need, and we will tell you if the price
              changes.
            </p>
            <div className="mt-4 grid gap-2.5">
              {o.card.points.map((p) => (
                <div key={p}>
                  <input type="hidden" name="shown" value={p} />
                  <Tick
                    name="point"
                    value={p}
                    checked={!o.skipped.includes(p)}
                    onChange={() => o.toggle(p)}
                  >
                    {p}
                  </Tick>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {o.card && o.extras.length ? (
          <section aria-labelledby="order-extras">
            <h2 id="order-extras" className={H2}>
              Add something?
            </h2>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {o.extras.map((e) => (
                <Tick
                  key={e.name}
                  name="extra"
                  value={e.name}
                  checked={o.chosen.some((c) => c.name === e.name)}
                  onChange={() => o.toggleExtra(e.name)}
                  end={e.price}
                >
                  {e.name}
                </Tick>
              ))}
            </div>
          </section>
        ) : null}

        {total ? (
          <p
            aria-live="polite"
            className="border-brand-200 bg-brand-50 text-on-surface -mt-4 rounded-xl border px-4 py-3.5 text-sm font-semibold"
          >
            {total}
          </p>
        ) : null}

        <section aria-labelledby="order-more">
          <h2 id="order-more" className={H2}>
            {o.card ? 'Tell us a little more' : 'What is the problem?'}
          </h2>
          <div className="mt-4 grid gap-5">
            <div>
              <label htmlFor={NEED_ID} className="text-sm font-semibold">
                {o.card ? 'What should we know? (optional)' : 'Write it in your own words'}
              </label>
              <textarea
                id={NEED_ID}
                name="need"
                rows={4}
                maxLength={1500}
                value={o.need}
                onChange={(e) => o.setNeed(e.target.value)}
                aria-describedby={o.problem ? 'order-problem' : undefined}
                placeholder={
                  o.card
                    ? 'For example: I sell shoes in Dubai and want more calls'
                    : 'For example: my website gets visitors, but nobody calls'
                }
                className={`${INPUT} resize-y`}
              />
              {o.problem ? (
                <p id="order-problem" role="alert" className="text-error mt-2 text-sm">
                  {o.problem}
                </p>
              ) : null}
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="order-business" className="text-sm font-semibold">
                  Your website or business name (optional)
                </label>
                <input
                  id="order-business"
                  name="business"
                  maxLength={200}
                  value={o.business}
                  onChange={(e) => o.setBusiness(e.target.value)}
                  className={INPUT}
                />
              </div>
              <div>
                <label htmlFor="order-name" className="text-sm font-semibold">
                  Your name (optional)
                </label>
                <input
                  id="order-name"
                  name="name"
                  maxLength={120}
                  autoComplete="name"
                  value={o.name}
                  onChange={(e) => o.setName(e.target.value)}
                  className={INPUT}
                />
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="order-send">
          <h2 id="order-send" className={H2}>
            How should we talk?
          </h2>
          <p className={HINT}>Your choices are already in the message.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="surface-card flex flex-col p-5">
              <h3 className="font-display text-on-surface font-bold">WhatsApp</h3>
              <p className={HINT}>Opens a chat with your message ready. You press send.</p>
              <WhatsAppLink className="mt-4 w-full sm:mt-auto">Send on WhatsApp</WhatsAppLink>
            </div>
            <div className="surface-card p-5">
              <h3 className="font-display text-on-surface font-bold">Email</h3>
              <label htmlFor={EMAIL_ID} className="mt-1.5 block text-sm">
                Your email, so we can reply
              </label>
              <input
                id={EMAIL_ID}
                name="email"
                type="text"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="off"
                spellCheck={false}
                maxLength={200}
                aria-describedby={state.status === 'error' ? 'order-error' : undefined}
                className={INPUT}
              />
              {state.status === 'error' ? (
                <p id="order-error" role="alert" className="text-error mt-2 text-sm">
                  {state.message}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={pending}
                className={`${BTN} bg-primary-container hover:bg-primary focus-visible:outline-primary-container mt-4 w-full text-white disabled:cursor-wait disabled:opacity-60`}
              >
                <Icon name="mail" size={18} />
                {pending ? 'Sending…' : 'Send my request'}
              </button>
            </div>
          </div>
          {o.email ? <WriteToUs /> : null}
          <details className="group mt-5 rounded-xl border border-[var(--border)] bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              See the message we will get
              <Icon
                name="expand_more"
                size={20}
                className="shrink-0 transition-transform group-open:rotate-180"
              />
            </summary>
            <p className="px-4 pb-4 text-sm leading-relaxed wrap-break-word whitespace-pre-line text-[var(--text-muted)]">
              {o.message}
            </p>
          </details>
        </section>
        <FormGuard />
      </form>

      <aside className="grid gap-6 lg:sticky lg:top-24">
        <div className="surface-card p-6">
          <h2 className="font-display text-on-surface text-lg font-extrabold">What happens next</h2>
          <ol className="mt-4 grid gap-4 text-sm">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="flex gap-3">
                <span
                  aria-hidden
                  className="bg-primary-container grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
                >
                  {i + 1}
                </span>
                <span>
                  <span className="text-on-surface block font-bold">{title}</span>
                  <span className="mt-0.5 block leading-relaxed text-[var(--text-muted)]">
                    {body}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="surface-card p-6">
          <h2 className="font-display text-on-surface text-lg font-extrabold">How payment works</h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
            {paymentLine(o.card, o.chosen)}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
            We tell you the payment methods for your country in our reply. Never pay anyone who
            contacts you from another number or email.
          </p>
        </div>
        {aside}
      </aside>

      {/* Phones only; the listing page's bar works the same way (globals.css). */}
      <div
        data-bottom-bar
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 gap-3 border-t border-[var(--border)] bg-white px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] lg:hidden"
      >
        <WhatsAppLink className="px-3!">WhatsApp</WhatsAppLink>
        <EmailJump className="bg-primary-container hover:bg-primary focus-visible:outline-primary-container px-3! text-white">
          Email
        </EmailJump>
      </div>
    </div>
  );
}

const STEPS = [
  ['You send your request', 'It is free and you are not buying anything yet.'],
  ['We reply with the final price', 'In writing, with the ways you can pay from your country.'],
  ['You say yes, then you pay', 'Work starts after your payment. If you say no, you owe nothing.'],
] as const;

/** Our address in plain sight, for a visitor whose country blocks WhatsApp. */
function WriteToUs() {
  const { email } = useOrder();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div className="mt-5 text-sm leading-relaxed text-[var(--text-muted)]">
      WhatsApp does not work in your country? Email works everywhere. You can also write to us
      yourself:{' '}
      <a
        href={`mailto:${email}`}
        className="text-brand-700 inline-block max-w-full font-semibold wrap-anywhere hover:underline"
      >
        {email}
      </a>{' '}
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(email);
          } catch {
            return; // The address is on the page, ready to be selected.
          }
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), 2500);
        }}
        className="text-on-surface hover:bg-ink-50 ml-1 inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-white px-2 py-1 text-xs font-semibold"
      >
        <Icon name="content_copy" size={14} />
        <span aria-live="polite">{copied ? 'Copied' : 'Copy address'}</span>
      </button>
    </div>
  );
}

function Done({ sent }: { sent: Sent }) {
  const { service, goToEmail } = useOrder();
  const heading = useRef<HTMLHeadingElement>(null);
  // Under a tall header the answer would start below the screen.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <div className="container-page py-12 lg:py-20">
      <div className="surface-card mx-auto flex max-w-xl flex-col items-center p-8 text-center sm:p-12">
        <Icon
          name={sent.by === 'email' ? 'check_circle' : 'chat'}
          size={52}
          className="text-primary-container"
        />
        <h2
          ref={heading}
          tabIndex={-1}
          className="font-display text-on-surface mt-4 text-2xl font-extrabold outline-hidden"
        >
          {sent.by === 'email'
            ? `Thank you${sent.name ? `, ${sent.name}` : ''}. We have your request.`
            : 'Now press send in WhatsApp'}
        </h2>
        {sent.by === 'email' ? (
          <>
            <p className="mt-3 leading-relaxed text-[var(--text-muted)]">
              We will reply to <b className="text-on-surface wrap-anywhere">{sent.email}</b> with
              the final price and how you can pay.
            </p>
            {sent.note ? (
              <p className="border-brand-200 bg-brand-50 mt-4 rounded-xl border px-4 py-3 text-sm font-semibold">
                {sent.note}
              </p>
            ) : null}
            <p className="text-on-surface mt-3 text-sm font-semibold">
              You have not bought anything yet.
            </p>
          </>
        ) : (
          <>
            <p className="mt-3 leading-relaxed text-[var(--text-muted)]">
              Your message is ready there. We reply in the same chat with the final price and how
              you can pay.
            </p>
            <p className="mt-4 text-sm">
              WhatsApp did not open?{' '}
              <button
                type="button"
                onClick={goToEmail}
                className="text-brand-700 font-semibold hover:underline"
              >
                Send by email
              </button>
            </p>
          </>
        )}
        <Link
          href={`${service.path}#prices`}
          className={`${BTN} bg-hero-navy hover:bg-ink-800 focus-visible:outline-hero-navy mt-7 text-white`}
        >
          Back to prices
        </Link>
      </div>
    </div>
  );
}
