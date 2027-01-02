'use client';

import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import { CustomPageView } from '@/components/custom-page';
import { Header } from '@/components/header';
import type { BodyExtras } from '@/components/blog/post-body';
import { businessKey } from '@/components/blog/post-body';
import { parseContent, walk, type Doc } from '@/lib/blog-content';
import { parsePage, type PageData } from '@/lib/custom-page';
import {
  closePreview,
  copyPage,
  deletePage,
  previewExtras,
  readVersion,
  savePage,
  savePreview,
  type OldAddress,
  type SavePageResult,
} from '@/lib/custom-page-actions';
import { slugify } from '@/lib/form-data';
import type { PageTab } from '@/lib/page-action';
import { placePage, siteNav } from '@/lib/nav-tree';
import type { EditablePage, PageEditorOptions, PageVersion } from '@/lib/page-editor-data';
import { aboveMine, leadsToPage } from '@/lib/page-links';
import {
  exportPage,
  importPage,
  instructions,
  pageChanges,
  paperOnPage,
  readPaste,
  readText,
} from '@/lib/page-paste';
import { verdictLine } from '@/lib/page-seo';
import type { Spot } from '@/lib/page-words';
import type { SeoBase } from '@/lib/seo-index';
import { cardsInside, heroOf, linkTargets, pageTrail, pathOf, withPage } from '@/lib/page-tree';
import type { BlogEditorHandle } from '../blog-editor/blog-editor';
import { Dialog } from '../dialog';
import { FormField, Pill, btn, inputCls } from '../kit';
import { useLeaveGuard } from '../leave-guard';
import { toast } from '../toaster';
import { AiTab, BEFORE_PASTE, type PasteDone } from './ai-tab';
import { ContentTab } from './content-tab';
import { SeoBadge, useDesk, usePageWords } from './desk';
import { DesignTab } from './design-tab';
import { FaqsTab } from './faqs-tab';
import { FullPreview } from './full-preview';
import { KeywordsTab } from './keywords-tab';
import { LinksTab } from './links-tab';
import { LivePreview, type Device } from './live-preview';
import { MenuTab } from './menu-tab';
import { asksFor, offered, pasteAbout } from './paste-about';
import { SeoTab } from './seo-tab';
import { TABS, fieldId, type Tab, type TabProps } from './types';

const LOST =
  'The page could not be saved. Check your internet and try again; your text is still here.';
type Problem = Extract<SavePageResult, { ok: false }>;
type LiveBlocks = Pick<BodyExtras, 'listings' | 'businesses' | 'prices'>;

/** The text without the empty line the writing screen keeps at its end. */
const written = (doc: Doc) => {
  const last = doc.content.at(-1);
  const end = last?.type === 'paragraph' && !last.content?.length ? -1 : undefined;
  return JSON.stringify(doc.content.slice(0, end));
};

/** Every part made safe to draw, each still in its own place. */
const drawn = (doc: Doc): Doc => ({
  type: 'doc',
  content: doc.content.map(
    (b) =>
      parseContent({ type: 'doc', content: [b] }).content[0] ?? {
        type: 'paragraph',
        attrs: { hidden: true },
      },
  ),
});

/**
 * One page made in the admin: its tabs on the left, the page as visitors will
 * see it on the right. All tabs work on one PageData held here, and stay
 * mounted, so nothing typed is lost by changing tabs or by a failed save.
 */
export function PageEditor({
  stored,
  initial,
  versions,
  oldAddresses,
  options,
  footer,
  firstTab,
  seo,
  now,
}: {
  /** Null for a page that has not been saved yet. */
  stored: Omit<EditablePage, 'data'> | null;
  initial: PageData;
  versions: PageVersion[];
  oldAddresses: OldAddress[];
  options: PageEditorOptions;
  /** The website's footer, drawn by the server. */
  footer: ReactNode;
  firstTab: Tab;
  seo: SeoBase;
  now: string;
}) {
  const router = useRouter();
  const id = stored?.id ?? 'new';
  const live = stored?.status === 'published';
  const known = Boolean(stored?.published_at);

  const [page, setPage] = useState<PageData>(() => ({
    ...initial,
    // Until it has been live, its address follows the title.
    slug:
      !known && (/^new-page-/.test(initial.slug) || initial.slug === slugify(initial.title))
        ? ''
        : initial.slug,
  }));
  const [startDoc] = useState(page.content);
  const [tab, setTab] = useState<Tab>(firstTab);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [conflict, setConflict] = useState<null | 'save' | 'publish' | 'draft'>(null);
  const [dialog, setDialog] = useState<null | 'delete' | 'history'>(null);
  const [device, setDevice] = useState<Device>('desktop');
  const [full, setFull] = useState(false);
  const [mark, setMark] = useState(true);
  /** It opened as a new page, so a paste is the likely start. */
  const [blank] = useState(!stored && !initial.title.trim());
  const [blocks, setBlocks] = useState<LiveBlocks>({ listings: {} });

  const editor = useRef<BlogEditorHandle>(null);
  const uploads = useRef(new Set<Promise<unknown>>());
  const seenAt = useRef(stored?.updated_at ?? '');
  const running = useRef(false);
  /** Counts changes, so that a save knows whether the page moved on meanwhile. */
  const changes = useRef(0);
  const text = useRef<string | null>(null);
  const latest = useRef(page);
  useEffect(() => {
    latest.current = page;
  });
  const leave = useLeaveGuard(dirty, () => setDirty(false));

  const touch = () => {
    changes.current++;
    setDirty(true);
  };
  const change = (patch: Partial<PageData>) => {
    setPage((p) => ({ ...p, ...patch }));
    touch();
  };
  const track = (work: Promise<unknown>) => {
    uploads.current.add(work);
    void work.finally(() => uploads.current.delete(work));
  };

  function onDoc(content: Doc) {
    const next = written(content);
    if (next === text.current) return;
    const first = text.current === null;
    text.current = next;
    setPage((p) => ({ ...p, content }));
    // What the writing screen makes of the saved text is not a change.
    if (!first) touch();
  }

  function open(to: Tab, field?: string) {
    setTab(to);
    if (!field) return;
    // Once the tab is on screen.
    requestAnimationFrame(() => {
      const el = document.getElementById(fieldId(field));
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const first = el?.matches('input, textarea, select, [tabindex]')
        ? el
        : el?.querySelector<HTMLElement>('input, textarea, select');
      first?.focus({ preventScroll: true });
    });
  }

  // ----- The page among the others, as it is on screen -----

  const seen = useDeferredValue(page);
  const shown = useMemo(
    () => ({
      ...seen,
      slug: seen.slug.replace(/^-+|-+$/g, '') || slugify(seen.title) || 'new-page',
    }),
    [seen],
  );
  const { moves } = options.frame;
  const path = pathOf(shown, options.pages, moves);
  const tree = useMemo(
    () => withPage(options.pages, id, shown, stored?.status ?? 'draft', moves),
    [options.pages, id, shown, stored?.status, moves],
  );
  const link = {
    id,
    path,
    title: shown.title || 'New page',
    header_place: shown.header_place,
    header_label: shown.header_label || null,
  };
  const under = options.header.find((r) => r.id === shown.header_under)?.url ?? null;
  const header = placePage(options.header, link, under);
  const nav = siteNav(header, tree, options.frame, true);

  // ----- The checks -----

  const content = useMemo(() => drawn(shown.content), [shown.content]);
  const words = usePageWords(shown, content, id, path, options);
  const desk = useDesk({
    base: seo,
    words,
    above: aboveMine(shown, options.pages),
    leads: leadsToPage(id, path, shown, {
      nav,
      tree,
      linked: options.pages,
      site: options.site,
      footer: options.footer,
      index: seo.index,
    }),
    countLeads: true,
    fix: ({ tab: to, field, block }: Spot) => {
      open(to, field);
      if (block !== undefined) editor.current?.goToBlock(block);
    },
  });

  // ----- Blocks that show live data -----

  const wanted = useMemo(
    () =>
      seen.content.content.filter((b) =>
        [...walk({ type: 'doc', content: [b] })].some((x) =>
          ['listing', 'businesses', 'pricing'].includes(x.type),
        ),
      ),
    [seen.content],
  );
  const wantedKey = JSON.stringify(
    wanted.flatMap((b) =>
      [...walk({ type: 'doc', content: [b] })].map((x) =>
        x.type === 'businesses' ? businessKey(x.attrs) : x.attrs?.service || x.attrs?.id || '',
      ),
    ),
  );
  const ask = useRef('');
  useEffect(() => {
    ask.current = JSON.stringify({ type: 'doc', content: wanted });
  });
  useEffect(() => {
    if (wantedKey === '[]') return;
    let off = false;
    const timer = setTimeout(async () => {
      const r = await previewExtras(ask.current).catch(() => null);
      if (!off && r?.ok) setBlocks(r.extras);
    }, 500);
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [wantedKey]);

  // ----- Saving -----

  async function whole(): Promise<string | null> {
    if (uploads.current.size) setBusy('Waiting for the pictures…');
    while (uploads.current.size) await Promise.allSettled([...uploads.current]);
    const content = await editor.current?.read();
    return content ? JSON.stringify({ ...latest.current, content }) : null;
  }

  async function save(intent: 'save' | 'publish' | 'draft', overwrite = false) {
    // A second press while the first is on its way would make two pages.
    if (running.current) return;
    running.current = true;
    setProblem(null);
    setNotes([]);
    setBusy('Saving…');
    try {
      const data = await whole();
      if (!data) return;
      setBusy(intent === 'publish' ? 'Publishing…' : 'Saving…');
      const from = changes.current;
      const r = await savePage({
        id: stored?.id ?? null,
        seenAt: seenAt.current,
        overwrite,
        intent,
        data,
      }).catch((): Problem => ({ ok: false, error: LOST }));
      if (!r.ok) {
        setFull(false);
        if (r.conflict) setConflict(intent);
        setProblem(r);
        if (r.tab) open(r.tab as PageTab, r.field);
        return;
      }
      seenAt.current = r.savedAt;
      setNotes(r.notes);
      setConflict(null);
      toast([r.message, verdictLine(desk.verdict)].filter(Boolean).join(' '));
      if (changes.current === from) setDirty(false);
      if (!stored) {
        setDirty(false);
        router.replace(`/admin/pages/${r.id}?tab=${tab}`);
      } else if (r.status === 'published') {
        // From here on the address is known, so it no longer follows the title.
        setPage((p) => ({ ...p, slug: p.slug || r.path.slice(r.path.lastIndexOf('/') + 1) }));
      }
      if (intent === 'publish') setFull(false);
    } finally {
      running.current = false;
      setBusy('');
    }
  }

  async function preview() {
    if (running.current) return;
    running.current = true;
    setProblem(null);
    setBusy('Opening the preview…');
    try {
      const data = await whole();
      const r = data ? await savePreview(id, data).catch(() => null) : null;
      if (r?.ok) setFull(true);
      else
        setProblem({ ok: false, error: r?.error ?? 'The preview could not be opened. Try again.' });
    } finally {
      running.current = false;
      setBusy('');
    }
  }

  async function restore(v: PageVersion) {
    setDialog(null);
    const r = await readVersion(v.id).catch(() => null);
    if (!r?.ok) {
      toast(r?.error ?? 'That version could not be opened. Try again.', { tone: 'error' });
      return;
    }
    const old = await onScreen();
    // Its address and place stay as they are now: links and Google know those.
    put({
      ...r.data,
      slug: old.slug,
      parent_id: old.parent_id,
      parent_path: old.parent_path,
    });
    toast('The earlier version is open here, at the present address. Save to make it the page.', {
      undo: () => put(old),
    });
  }

  /** The page with the last words typed into it. */
  async function onScreen(): Promise<PageData> {
    const typed = await editor.current?.read();
    return typed ? { ...latest.current, content: typed } : latest.current;
  }
  /** Puts another state of the page on the screen, its text in the writing screen too. */
  function put(p: PageData) {
    setPage(p);
    editor.current?.replace(p.content);
    touch();
  }

  // ----- AI & paste -----

  const about = pasteAbout({ id, paths: [path] }, options, seo.index, known);

  async function paste(text: string): Promise<PasteDone> {
    const from = readPaste(text);
    const old = await onScreen();
    const { next, skipped } =
      from.kind === 'html'
        ? paperOnPage(old, (await import('@/lib/page-html')).readHtml(from.html), about, true)
        : from.kind === 'text'
          ? paperOnPage(old, readText(from.text), about, false)
          : from.kind === 'json'
            ? importPage(old, from.value, about)
            : { next: { ...old, schema_custom: from.text }, skipped: [] };
    // Only what a page may hold, as the server will read it again on saving.
    const made = parsePage(next);
    const before = parsePage(old);
    const changed = pageChanges(before, made);
    if (changed.length) put(made);
    return {
      changes: changed,
      skipped,
      undo: async () => {
        const now = await onScreen();
        put(old);
        toast(BEFORE_PASTE, { undo: () => put(now) });
      },
    };
  }

  function onKeyDown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void save('save');
    }
  }

  const props: TabProps = {
    id,
    // The fields show what is typed at once; everything worked out from it may follow.
    page,
    change,
    options,
    tree,
    path,
    live,
    known,
    nav,
    header,
    editor,
    desk,
    open,
    track,
  };

  const mobile = placePage(options.mobile, link, under);
  const hero = heroOf(shown.hero);
  const site = (route: string) => options.site.find((s) => s.route === route);

  return (
    <div className="flex flex-1 flex-col gap-4" onKeyDown={onKeyDown}>
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <h1 className="font-display m-0 truncate text-[22px] font-bold text-[#062347]">
            {page.title || 'New page'}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#64748B]">
            <Pill tone={live ? 'published' : 'draft'}>{live ? 'Published' : 'Draft'}</Pill>
            <SeoBadge verdict={desk.verdict} onClick={() => open('seo')} />
            <span className="break-all">{path}</span>
            {live ? (
              <a
                href={stored?.path}
                target="_blank"
                rel="noopener"
                className="font-semibold text-[#1884E7]"
              >
                View page ↗
              </a>
            ) : null}
          </div>
        </div>
        {stored ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn.secondary} onClick={() => setDialog('history')}>
              History
            </button>
            <CopyButton id={stored.id} />
            <button type="button" className={btn.dangerGhost} onClick={() => setDialog('delete')}>
              Delete
            </button>
          </div>
        ) : null}
      </div>

      <div className="grid flex-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <div
            role="tablist"
            aria-label="Page settings"
            className="flex gap-4 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white px-4"
          >
            {TABS.map(([key, name]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`tab-${key}`}
                aria-selected={tab === key}
                aria-controls={`panel-${key}`}
                onClick={() => setTab(key)}
                className="shrink-0 cursor-pointer border-0 border-b-2 border-solid border-transparent bg-transparent px-0.5 pt-3 pb-2.5 text-[13.5px] font-semibold text-[#64748B] aria-selected:border-[#0C8226] aria-selected:text-[#062347]"
              >
                {name}
              </button>
            ))}
          </div>
          <Panel name="content" tab={tab}>
            <ContentTab
              {...props}
              initial={startDoc}
              onDoc={onDoc}
              extras={{
                author: options.author,
                listings: blocks.listings,
                businesses: blocks.businesses,
                prices: blocks.prices,
                pages: cardsInside({ id }, tree),
                labels: options.labels,
              }}
            />
          </Panel>
          <Panel name="faqs" tab={tab}>
            <FaqsTab {...props} />
          </Panel>
          <Panel name="links" tab={tab}>
            <LinksTab {...props} />
          </Panel>
          <Panel name="design" tab={tab}>
            <DesignTab design={page.design} onChange={(design) => change({ design })} />
          </Panel>
          <Panel name="menu" tab={tab}>
            <MenuTab {...props} oldAddresses={oldAddresses} />
          </Panel>
          <Panel name="seo" tab={tab}>
            <SeoTab
              {...props}
              dates={{
                updated: stored?.updated_at ?? now,
                published: stored?.published_at ?? null,
              }}
            />
          </Panel>
          <Panel name="keywords" tab={tab}>
            <KeywordsTab
              desk={desk}
              keyword={page.focus_keyword}
              others={page.other_keywords}
              change={change}
              saved={Boolean(stored)}
              mark={mark}
              onMark={setMark}
              onMerge={(to) => {
                change({ redirect_to: to.path, redirect_code: 301 });
                open('menu', 'redirect');
                toast(`Visitors of this page will go to “${to.name}” once you save.`);
              }}
            />
          </Panel>
          <Panel name="ai" tab={tab}>
            <AiTab
              desk={desk}
              blank={blank}
              byline={{
                checked: page.design.byline,
                onChange: (byline) => change({ design: { ...page.design, byline } }),
              }}
              copyText={(task, want) =>
                instructions({
                  task,
                  want,
                  fixes: asksFor(desk, task),
                  page: exportPage(page, about),
                  site: false,
                  addresses: offered(about, seo.index),
                  services: [...about.services],
                  limits: seo.rules,
                })
              }
              paste={paste}
              liveNote={
                live
                  ? 'The live page changes when you press “Save changes”.'
                  : 'Visitors see it once you publish the page.'
              }
            />
          </Panel>
        </div>

        <div className="sticky top-0 hidden h-[calc(100vh-150px)] min-w-0 flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white xl:flex">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-3 py-2">
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-[#062347]">What visitors will see</div>
              <div className="truncate text-[12px] text-[#64748B]">Click a part to change it</div>
            </div>
            {(['desktop', 'phone'] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={device === d}
                onClick={() => setDevice(d)}
                className={device === d ? btn.primary : btn.secondary}
              >
                {d === 'desktop' ? 'Desktop' : 'Phone'}
              </button>
            ))}
            <button
              type="button"
              disabled={Boolean(busy)}
              className={btn.secondary}
              onClick={preview}
            >
              Full preview
            </button>
          </div>
          <LivePreview
            device={device}
            mark={tab === 'keywords' && mark ? words.keyword : ''}
            onPart={(part) => {
              const n = Number(part);
              if (part === 'title') open('content', 'title');
              else if (part === 'hero') open('content', 'hero');
              else if (part === 'answer') open('faqs', 'question');
              else if (part === 'byline') open('design');
              else if (part === 'children') open('content', 'place');
              else if (!Number.isInteger(n)) return;
              else if (page.content.content[n]?.type === 'faq') open('faqs', `faq-${n}`);
              else {
                open('content');
                editor.current?.goToBlock(n);
              }
            }}
          >
            {shown.design.menu ? (
              <Header
                nav={nav}
                mobileNav={siteNav(mobile, tree, options.phoneFrame, true)}
                {...options.chrome}
              />
            ) : null}
            <CustomPageView
              marked
              page={{ ...shown, content }}
              hero={hero}
              trail={pageTrail(shown, tree, site)}
              links={linkTargets(shown.links, tree, moves)}
              updated={now}
              extras={{
                author: options.author,
                preview: true,
                ...blocks,
                pages: cardsInside({ id }, tree),
                labels: options.labels,
              }}
              onHero={
                <span
                  data-part="hero"
                  role="button"
                  className="absolute top-3 right-3 z-10 rounded-lg bg-white px-3 py-2 text-[13px] font-semibold text-[#062347] shadow"
                >
                  {hero ? 'Change hero image' : 'Add hero image'}
                </span>
              }
            />
            {shown.design.footer ? footer : null}
          </LivePreview>
        </div>
      </div>

      <div className="sticky bottom-0 z-20 -mx-6 -mb-12 border-t border-[#E2E8F0] bg-white px-6 py-3">
        {problem ? (
          <div
            role="alert"
            className="mb-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[13px] text-[#991B1B]"
          >
            {problem.error}{' '}
            {problem.href ? (
              <a
                href={problem.href}
                target="_blank"
                rel="noopener"
                className="font-semibold underline"
              >
                Open that page ↗
              </a>
            ) : null}
          </div>
        ) : null}
        {notes.map((n) => (
          <div
            key={n}
            role="status"
            className="mb-2.5 rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-3 py-2 text-[13px] text-[#92400E]"
          >
            {n}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="m-0 mr-auto text-[13px] text-[#64748B]">
            {busy ||
              (dirty
                ? 'You have changes that are not saved.'
                : stored
                  ? 'Everything is saved.'
                  : '')}
          </p>
          <button
            type="button"
            className={btn.secondary}
            disabled={Boolean(busy)}
            onClick={preview}
          >
            Preview
          </button>
          {live ? (
            <>
              <button
                type="button"
                className={btn.secondary}
                disabled={Boolean(busy)}
                onClick={() => save('draft')}
              >
                Back to draft
              </button>
              <button
                type="button"
                className={btn.primary}
                disabled={Boolean(busy)}
                onClick={() => save('save')}
              >
                Save changes
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={btn.secondary}
                disabled={Boolean(busy)}
                onClick={() => save('save')}
              >
                Save draft
              </button>
              <button
                type="button"
                className={btn.primary}
                disabled={Boolean(busy)}
                onClick={() => save('publish')}
              >
                Publish
              </button>
            </>
          )}
        </div>
      </div>

      {full ? (
        <FullPreview
          src={`/page-preview/${id}?with=${id}`}
          title={page.title || 'New page'}
          live={live}
          busy={busy}
          onPublish={() => save(live ? 'save' : 'publish')}
          onClose={() => {
            setFull(false);
            void closePreview(id).catch(() => null);
          }}
        />
      ) : null}
      {dialog === 'delete' && stored ? (
        <DeleteDialog
          stored={stored}
          title={page.title}
          inside={options.pages.filter((p) => p.parent_id === id).map((p) => p.title)}
          onCancel={() => setDialog(null)}
          onDone={(message) => {
            setDirty(false);
            toast(message);
            router.push('/admin/pages');
          }}
        />
      ) : null}
      {dialog === 'history' ? (
        <Dialog
          title="Earlier versions"
          body="The last 10 saves are kept. Opening one changes nothing until you save."
          onCancel={() => setDialog(null)}
          footer={
            <button type="button" className={btn.secondary} onClick={() => setDialog(null)}>
              Close
            </button>
          }
        >
          {versions.length ? (
            <ul className="m-0 flex max-h-[50vh] list-none flex-col divide-y divide-[#EEF2F7] overflow-y-auto p-0">
              {versions.map((v) => (
                <li key={v.id} className="flex items-center gap-3 py-2 text-[13.5px]">
                  <span className="flex-1">
                    Replaced {new Date(v.saved_at).toLocaleString('en-GB')}
                    {v.by ? <span className="text-[#64748B]">, saved by {v.by}</span> : null}
                  </span>
                  <button type="button" className={btn.secondary} onClick={() => restore(v)}>
                    Open
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-[13.5px] text-[#64748B]">
              Nothing yet. Each time you save a change, the version before it is kept here.
            </p>
          )}
        </Dialog>
      ) : null}
      {conflict ? (
        <Dialog
          title="Someone else changed this page"
          body="It was saved from another window after you opened it here. Saving now replaces their version with yours; theirs stays in History."
          onCancel={() => setConflict(null)}
          footer={
            <>
              <a
                href={`/admin/pages/${id}`}
                target="_blank"
                rel="noopener"
                className={`${btn.secondary} mr-auto hover:no-underline`}
              >
                See their version
              </a>
              <button type="button" className={btn.secondary} onClick={() => setConflict(null)}>
                Keep writing
              </button>
              <button
                type="button"
                className={btn.danger}
                onClick={() => {
                  const intent = conflict;
                  setConflict(null);
                  void save(intent, true);
                }}
              >
                Replace with mine
              </button>
            </>
          }
        />
      ) : null}
      {leave}
    </div>
  );
}

export function Panel({ name, tab, children }: { name: Tab; tab: Tab; children: ReactNode }) {
  return (
    <div
      role="tabpanel"
      id={`panel-${name}`}
      aria-labelledby={`tab-${name}`}
      hidden={tab !== name}
      className={tab === name ? 'flex flex-col gap-4' : undefined}
    >
      {children}
    </div>
  );
}

function CopyButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={btn.secondary}
      onClick={async () => {
        setBusy(true);
        const r = await copyPage(id).catch(() => null);
        setBusy(false);
        if (!r?.ok) {
          toast(r?.error ?? 'The page could not be copied. Try again.', { tone: 'error' });
          return;
        }
        toast('Copied as a draft.');
        router.push(`/admin/pages/${r.id}`);
      }}
    >
      {busy ? 'Copying…' : 'Copy'}
    </button>
  );
}

function DeleteDialog({
  stored,
  title,
  inside,
  onCancel,
  onDone,
}: {
  stored: Omit<EditablePage, 'data'>;
  title: string;
  inside: string[];
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog
      title={`Delete “${title || 'this page'}”?`}
      body={
        inside.length
          ? `There are pages inside it: ${inside.join(', ')}. Move or delete them first.`
          : 'Its text, its history and its link in the menus go with it. This cannot be undone. To only hide it, use “Back to draft”.'
      }
      onCancel={onCancel}
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={onCancel}>
            Cancel
          </button>
          {inside.length ? null : (
            <button
              type="button"
              disabled={busy}
              className={btn.danger}
              onClick={async () => {
                setBusy(true);
                const r = await deletePage(stored.id, to).catch(() => null);
                setBusy(false);
                if (r?.ok) onDone(r.message);
                else setError(r?.error ?? 'The page could not be deleted. Try again.');
              }}
            >
              {busy ? 'Deleting…' : 'Delete'}
            </button>
          )}
        </>
      }
    >
      {inside.length || !stored.published_at ? null : (
        <FormField
          label="Send its visitors to"
          htmlFor="delete-to"
          help={`People who open ${stored.path} go here. Left empty, they see “page not found”.`}
        >
          <input
            id="delete-to"
            value={to}
            maxLength={500}
            placeholder="/seo-services"
            onChange={(e) => setTo(e.target.value)}
            className={inputCls}
          />
        </FormField>
      )}
      {error ? (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
