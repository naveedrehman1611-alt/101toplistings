'use client';

import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { OwnMeta } from '@/lib/meta-text';
import type { PageEditorOptions } from '@/lib/page-editor-data';
import { cardsInside } from '@/lib/page-tree';
import {
  changesOf,
  countChanges,
  putBack,
  same,
  wholeOriginal,
  type Change,
  type SiteData,
} from '@/lib/site-edit';
import { aboveSite } from '@/lib/page-links';
import {
  exportSite,
  importSite,
  instructions,
  paperOnSite,
  readPaste,
  readText,
} from '@/lib/page-paste';
import { PasteError } from '@/lib/page-parts';
import { verdictLine } from '@/lib/page-seo';
import type { Spot } from '@/lib/page-words';
import type { SeoBase } from '@/lib/seo-index';
import { editSitePage } from '@/lib/site-pages';
import type { SitePageToEdit } from '@/lib/site-editor-data';
import {
  lockSitePage,
  readSiteVersion,
  removeSitePage,
  saveSitePage,
  saveSitePreview,
  type SaveSiteResult,
} from '@/lib/site-page-actions';
import type { BlogEditorHandle } from '../blog-editor/blog-editor';
import { Dialog } from '../dialog';
import { FormField, Pill, btn, inputCls, rowAct, selectCls } from '../kit';
import { useLeaveGuard } from '../leave-guard';
import { toast } from '../toaster';
import { AiTab, BEFORE_PASTE, type PasteDone } from './ai-tab';
import { SeoBadge, useDesk, useSiteWords } from './desk';
import { DesignTab } from './design-tab';
import { FullPreview } from './full-preview';
import { KeywordsTab } from './keywords-tab';
import type { Device } from './live-preview';
import { Panel } from './page-editor';
import { asksFor, offered, pasteAbout } from './paste-about';
import { SiteContentTab, trimmed } from './site-content-tab';
import { SitePreviewFrame } from './site-preview';
import { SiteFaqsTab, SiteLinksTab, SiteMenuTab, SiteSeoTab, leadsToSite } from './site-tabs';
import type { SiteTabProps } from './site-types';
import { TABS, fieldId, type Tab } from './types';

const LOST =
  'The page could not be saved. Check your internet and try again; your changes are still here.';
type Problem = Extract<SaveSiteResult, { ok: false }>;

const written = (d: SiteData): SiteData => ({
  ...d,
  // A new part nobody wrote anything in is not kept.
  parts: d.parts.filter(
    (i) => !i.content || i.content.content.some((b) => b.attrs?.heading || !isBlank(b)),
  ),
});
const isBlank = (b: { type: string; content?: unknown[] }) =>
  ['paragraph', 'heading'].includes(b.type) && !b.content?.length;

/**
 * One page of the website itself: the same tabs as a page made in the admin, but
 * its parts are the ones the code draws, and saving changes the live page. What
 * it was like when the page manager came can always be had back.
 */
export function SitePageEditor({
  page,
  options,
  own,
  seo,
  firstTab,
}: {
  page: SitePageToEdit;
  options: PageEditorOptions;
  own: OwnMeta;
  seo: SeoBase;
  firstTab: Tab;
}) {
  const { spec, original, locked } = page;
  const { route } = spec;
  const router = useRouter();
  const [data, setData] = useState(page.data);
  const [saved, setSaved] = useState(page.data);
  const [anew, setAnew] = useState(0);
  const [tab, setTab] = useState<Tab>(firstTab);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [dialog, setDialog] = useState<
    null | 'history' | 'changes' | 'original' | 'remove' | 'conflict'
  >(null);
  /** The page this one is to be merged into. */
  const [into, setInto] = useState('');
  const [mark, setMark] = useState(true);
  const [device, setDevice] = useState<Device>('desktop');
  const [full, setFull] = useState(false);
  const [turn, setTurn] = useState(0);

  const editors = useRef(new Map<string, BlogEditorHandle>());
  const uploads = useRef(new Set<Promise<unknown>>());
  const stamp = useRef(page.stamp);
  const running = useRef(false);
  const latest = useRef(data);
  useEffect(() => {
    latest.current = data;
  });

  const dirty = useMemo(() => !same(data, saved), [data, saved]);
  const leave = useLeaveGuard(dirty, () => setData(saved));
  const seen = useDeferredValue(data);
  const changes = useMemo(() => changesOf(spec, original, seen), [spec, original, seen]);
  const name = data.short_name || spec.name;

  const edit: SiteTabProps['edit'] = (next, again) => {
    setData(next);
    if (again) setAnew((n) => n + 1);
  };
  const track = (work: Promise<unknown>) => {
    uploads.current.add(work);
    void work.finally(() => uploads.current.delete(work));
  };
  const toggle = (key: string) =>
    setOpened((o) => {
      const next = new Set(o);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const close = (key: string) =>
    setOpened((o) => (o.has(key) ? new Set([...o].filter((k) => k !== key)) : o));

  function open(to: Tab, field?: string) {
    setTab(to);
    if (!field) return;
    // Once the tab is on screen.
    requestAnimationFrame(() => {
      const el = document.getElementById(fieldId(field));
      el?.scrollIntoView({ block: field.startsWith('part-') ? 'start' : 'center' });
      const first = el?.matches('input, textarea, select, [tabindex]')
        ? el
        : el?.querySelector<HTMLElement>('input, textarea, select, button');
      first?.focus({ preventScroll: true });
    });
  }
  /** Opens a part of the page with its fields. */
  function openPart(key: string) {
    setOpened((o) => new Set(o).add(key));
    open('content', `part-${key}`);
  }
  function openChange(c: Change) {
    setDialog(null);
    if (c.tab === 'content' && /^(text|on|hide|new):/.test(c.key) && c.at) openPart(c.at);
    else open(c.tab, c.at);
  }

  // ----- The checks -----

  const words = useSiteWords(spec, seen, own, page.path, options);
  const desk = useDesk({
    base: seo,
    words,
    above: aboveSite(spec.parent),
    leads: leadsToSite(spec, seen, page, options.pages, seo.index),
    countLeads: false,
    fix: ({ tab: to, field, part }: Spot) => {
      // The questions of its own parts stand in both tabs; the short answer only in FAQs.
      if (part && !field) openPart(part);
      else if (to === 'content' && field === 'title') openPart(spec.parts[0].key);
      else open(to, field);
    },
  });

  // ----- The preview beside the fields -----

  useEffect(() => {
    if (data === page.data || locked) return;
    const timer = setTimeout(async () => {
      const r = await saveSitePreview(route, JSON.stringify(written(latest.current))).catch(
        () => null,
      );
      if (r?.ok) setTurn((t) => t + 1);
    }, 700);
    return () => clearTimeout(timer);
  }, [data, page.data, locked, route]);

  // ----- Saving -----

  /** The page with what is still being written or uploaded in its new parts. */
  async function whole(): Promise<SiteData> {
    if (uploads.current.size) setBusy('Waiting for the pictures…');
    while (uploads.current.size) await Promise.allSettled([...uploads.current]);
    const docs = new Map<string, SiteData['parts'][number]['content']>();
    for (const [key, handle] of editors.current) docs.set(key, trimmed(await handle.read()));
    const now = latest.current;
    return {
      ...now,
      parts: now.parts.map((i) => (docs.has(i.key) ? { ...i, content: docs.get(i.key)! } : i)),
    };
  }

  async function save(overwrite = false) {
    if (running.current || locked) return;
    running.current = true;
    setProblem(null);
    setBusy('Saving…');
    try {
      const sent = await whole();
      setBusy('Saving…');
      const from = latest.current;
      const r = await saveSitePage({
        route,
        seenAt: stamp.current,
        overwrite,
        data: JSON.stringify(written(sent)),
      }).catch((): Problem => ({ ok: false, error: LOST }));
      if (!r.ok) {
        setFull(false);
        if (r.conflict) setDialog('conflict');
        setProblem(r);
        const { tab: to, field } = r;
        if (to === 'content' && field && /^(new-|[a-z_]+$)/.test(field) && isPart(field)) {
          openPart(field);
        } else if (to) open(to, field);
        return;
      }
      stamp.current = r.stamp;
      setDialog(null);
      toast([r.message, verdictLine(desk.verdict)].filter(Boolean).join(' '));
      // What the server made of the address and the links is what is there now.
      const kept = { ...written(sent), slug: r.data.slug, header: r.data.header };
      setSaved(kept);
      if (latest.current === from) setData(kept);
      setFull(false);
    } finally {
      running.current = false;
      setBusy('');
    }
  }
  const isPart = (key: string) =>
    spec.parts.some((p) => p.key === key) || data.parts.some((i) => i.key === key);

  async function preview() {
    if (running.current) return;
    running.current = true;
    setProblem(null);
    setBusy('Opening the preview…');
    try {
      const r = await saveSitePreview(route, JSON.stringify(written(await whole()))).catch(
        () => null,
      );
      if (r?.ok) setFull(true);
      else
        setProblem({ ok: false, error: r?.error ?? 'The preview could not be opened. Try again.' });
    } finally {
      running.current = false;
      setBusy('');
    }
  }

  /** Puts another state on the screen, which Undo takes back. */
  function show(next: SiteData, message: string) {
    const before = latest.current;
    setDialog(null);
    edit(() => next, true);
    toast(message, { undo: () => edit(() => before, true) });
  }

  // ----- AI & paste -----

  const about = pasteAbout({ id: '', paths: [route, page.path] }, options, seo.index, true);
  const shownToGoogle = { title: words.title, description: own.description };

  async function paste(text: string): Promise<PasteDone> {
    const from = readPaste(text);
    if (from.kind === 'schema') {
      throw new PasteError(
        'This is schema. The website writes the schema of this page by itself, so there is no place for it here.',
      );
    }
    const old = await whole();
    setBusy('');
    const { next, skipped } =
      from.kind === 'json'
        ? importSite(spec, old, from.value, about, shownToGoogle)
        : paperOnSite(
            spec,
            old,
            from.kind === 'html'
              ? (await import('@/lib/page-html')).readHtml(from.html)
              : readText(from.text),
            about,
          );
    const changed = changesOf(spec, old, next);
    if (changed.length) edit(() => next, true);
    return {
      changes: changed.map((c) => (c.added ? `New: ${c.label}` : c.label)),
      skipped,
      undo: () => void show(old, BEFORE_PASTE),
    };
  }

  async function restore(id: string) {
    setDialog(null);
    const r = await readSiteVersion(route, id).catch(() => null);
    if (!r?.ok) {
      toast(r?.error ?? 'That version could not be opened. Try again.', { tone: 'error' });
      return;
    }
    show(
      { ...r.data, slug: latest.current.slug },
      'The earlier version is open here, at the present address. Save to make it the page.',
    );
  }

  async function lock() {
    setBusy(locked ? 'Unlocking…' : 'Locking…');
    const r = await lockSitePage(route, !locked).catch(() => null);
    setBusy('');
    if (r?.ok) toast(r.message);
    else toast(r?.error ?? 'That did not work. Try again.', { tone: 'error' });
  }

  function onKeyDown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void save();
    }
  }

  const props: SiteTabProps = {
    spec,
    data,
    original,
    changes,
    edit,
    page,
    options,
    anew,
    desk,
    open,
    track,
  };
  const src = `/page-preview/site${route === '/' ? '' : route}`;
  const count = countChanges(changes);

  return (
    <div className="flex flex-1 flex-col gap-4" onKeyDown={onKeyDown}>
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <h1 className="font-display m-0 truncate text-[22px] font-bold text-[#062347]">{name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#64748B]">
            <Pill tone="published">Website page</Pill>
            <SeoBadge verdict={desk.verdict} onClick={() => open('seo')} />
            {locked ? <Pill tone="draft">Locked</Pill> : null}
            <span className="break-all">{page.path}</span>
            <a
              href={page.path}
              target="_blank"
              rel="noopener"
              className="font-semibold text-[#1884E7]"
            >
              View page ↗
            </a>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn.secondary} onClick={() => setDialog('history')}>
            History
          </button>
          {options.admin ? (
            <button
              type="button"
              className={btn.secondary}
              disabled={Boolean(busy) || (dirty && !locked)}
              title={dirty && !locked ? 'Save your changes first' : undefined}
              onClick={lock}
            >
              {locked ? 'Unlock this page' : 'Lock this page'}
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 text-[13.5px]">
        <p className="m-0 min-w-0 flex-1 basis-60" role="status">
          {count ? (
            <>
              <b className="font-semibold text-[#062347]">{count}</b>{' '}
              <span className="text-[#64748B]">since the page manager came.</span>
            </>
          ) : (
            <span className="text-[#64748B]">
              This page is as it was the day the page manager came.
            </span>
          )}
        </p>
        {count ? (
          <>
            <button type="button" className={btn.secondary} onClick={() => setDialog('changes')}>
              What changed
            </button>
            <button
              type="button"
              className={btn.secondary}
              disabled={locked}
              onClick={() => setDialog('original')}
            >
              Whole page back to the original
            </button>
          </>
        ) : null}
        <details className="basis-full text-[13px] text-[#475569]">
          <summary className="cursor-pointer font-semibold text-[#1884E7]">
            What can be changed on this page, and what cannot
          </summary>
          <ul className="m-0 mt-2 list-disc pl-5 leading-relaxed">
            <li>
              Can change: its words, pictures, questions, the order of its parts, new parts, its
              fonts and colours, its place in the menu, and its title and description for Google.
            </li>
            {spec.parts.some((p) => p.working) ? (
              <li>
                Parts marked “Working part” do the website’s own work, such as a form or a live
                list. Their place and words can change; how they work is in the code.
              </li>
            ) : null}
            <li>
              {spec.fixed
                ? 'Cannot change: its address, and it cannot be removed, because the website’s own work runs on it.'
                : 'Its address can change and the page can be removed (admin only). The old address then leads visitors on by itself.'}
            </li>
          </ul>
        </details>
      </div>
      {locked ? (
        <div className="rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 text-[13.5px] text-[#92400E]">
          This page is locked, so nothing on it can be changed by mistake.
          {options.admin ? ' Unlock it to edit.' : ' Ask an admin to unlock it.'}
        </div>
      ) : null}

      <div className="grid flex-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <div
            role="tablist"
            aria-label="Page settings"
            className="flex gap-4 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white px-4"
          >
            {TABS.map(([key, label]) => (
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
                {label}
              </button>
            ))}
          </div>
          <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0" inert={locked}>
            <Panel name="content" tab={tab}>
              <SiteContentTab
                {...props}
                opened={opened}
                toggle={toggle}
                editors={editors}
                extras={{
                  author: options.author,
                  listings: {},
                  pages: cardsInside({ route }, options.pages),
                  labels: options.labels,
                }}
              />
            </Panel>
            <Panel name="faqs" tab={tab}>
              <SiteFaqsTab {...props} close={close} />
            </Panel>
            <Panel name="links" tab={tab}>
              <SiteLinksTab {...props} />
            </Panel>
            <Panel name="design" tab={tab}>
              <DesignTab
                site
                design={data.design}
                onChange={(design) => edit((d) => ({ ...d, design }))}
              />
            </Panel>
            <Panel name="menu" tab={tab}>
              <SiteMenuTab
                {...props}
                onRemove={() => {
                  setInto('');
                  setDialog('remove');
                }}
              />
            </Panel>
            <Panel name="seo" tab={tab}>
              <SiteSeoTab {...props} own={own} />
            </Panel>
            <Panel name="keywords" tab={tab}>
              <KeywordsTab
                desk={desk}
                keyword={data.focus_keyword}
                others={data.other_keywords}
                change={(k) => edit((d) => ({ ...d, ...k }))}
                saved
                mark={mark}
                onMark={setMark}
                onMerge={
                  options.admin && !spec.fixed
                    ? (to) => {
                        setInto(to.path);
                        setDialog('remove');
                      }
                    : null
                }
              />
            </Panel>
            <Panel name="ai" tab={tab}>
              <AiTab
                desk={desk}
                blank={false}
                byline={null}
                copyText={(task, want) =>
                  instructions({
                    task,
                    want,
                    fixes: asksFor(desk, task),
                    page: exportSite(spec, data, page.path, shownToGoogle, about),
                    site: true,
                    addresses: offered(about, seo.index),
                    services: [...about.services],
                    limits: seo.rules,
                  })
                }
                paste={paste}
                liveNote="The live page changes when you press “Save changes”."
              />
            </Panel>
          </fieldset>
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
              disabled={Boolean(busy) || locked}
              className={btn.secondary}
              onClick={preview}
            >
              Full preview
            </button>
          </div>
          <SitePreviewFrame
            src={`${src}?view=saved`}
            turn={turn}
            device={device}
            mark={tab === 'keywords' && mark ? words.keyword : ''}
            onPart={(part) => {
              if (locked) return;
              if (part === 'answer') open('faqs', 'question');
              else openPart(part === 'hero' ? spec.parts[0].key : part);
            }}
          />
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
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="m-0 mr-auto text-[13px] text-[#64748B]">
            {busy ||
              (dirty
                ? 'Not saved yet. The live page changes when you save.'
                : 'Everything is saved.')}
          </p>
          <button
            type="button"
            className={btn.secondary}
            disabled={Boolean(busy) || locked}
            onClick={preview}
          >
            Preview
          </button>
          <button
            type="button"
            className={btn.primary}
            disabled={Boolean(busy) || locked}
            onClick={() => save()}
          >
            Save changes
          </button>
        </div>
      </div>

      {full ? (
        <FullPreview
          src={src}
          original={`${src}?view=original`}
          title={name}
          live
          busy={busy}
          onPublish={() => save()}
          onClose={() => setFull(false)}
        />
      ) : null}
      {dialog === 'changes' ? (
        <ChangesDialog
          changes={changes}
          locked={locked}
          onBack={(c) => edit((d) => putBack(spec, original, d, c.key), true)}
          onOpen={openChange}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'original' ? (
        <Dialog
          title="Whole page back to the original?"
          body={`“${name}” goes back to how it was the day the page manager came: its words, pictures, parts, look, header link and Google texts. Its address stays, and words it shares with other pages stay. New parts are kept under “Removed parts”. Nothing changes on the website until you save.`}
          onCancel={() => setDialog(null)}
          footer={
            <>
              <button type="button" className={btn.secondary} onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button
                type="button"
                className={btn.primary}
                onClick={() =>
                  show(
                    wholeOriginal(spec, original, latest.current),
                    'The original is open here. Save to make it the page.',
                  )
                }
              >
                Original back
              </button>
            </>
          }
        />
      ) : null}
      {dialog === 'history' ? (
        <Dialog
          title="Earlier versions"
          body="The last 10 saves are kept, and the original for good. Opening one changes nothing until you save."
          onCancel={() => setDialog(null)}
          footer={
            <button type="button" className={btn.secondary} onClick={() => setDialog(null)}>
              Close
            </button>
          }
        >
          <ul className="m-0 flex max-h-[50vh] list-none flex-col divide-y divide-[#EEF2F7] overflow-y-auto p-0">
            {page.versions.map((v) => (
              <li key={v.id} className="flex items-center gap-3 py-2 text-[13.5px]">
                <span className="flex-1">
                  Replaced {new Date(v.saved_at).toLocaleString('en-GB')}
                  {v.by ? <span className="text-[#64748B]">, saved by {v.by}</span> : null}
                </span>
                <button
                  type="button"
                  className={btn.secondary}
                  disabled={locked}
                  onClick={() => restore(v.id)}
                >
                  Open
                </button>
              </li>
            ))}
            <li className="flex items-center gap-3 py-2 text-[13.5px]">
              <span className="flex-1 font-semibold">The original</span>
              <button
                type="button"
                className={btn.secondary}
                disabled={locked}
                onClick={() => setDialog('original')}
              >
                Open
              </button>
            </li>
          </ul>
        </Dialog>
      ) : null}
      {dialog === 'remove' ? (
        <RemoveDialog
          route={route}
          name={name}
          path={page.path}
          options={options}
          first={into || (options.site.find((s) => s.route === spec.parent)?.path ?? '')}
          onCancel={() => setDialog(null)}
          onDone={(message) => {
            setData(saved);
            toast(message);
            router.push('/admin/pages');
          }}
        />
      ) : null}
      {dialog === 'conflict' ? (
        <Dialog
          title="Someone else changed this page"
          body="It was saved from another window after you opened it here. Saving now replaces their version with yours; theirs stays in History."
          onCancel={() => setDialog(null)}
          footer={
            <>
              <a
                href={editSitePage(route)}
                target="_blank"
                rel="noopener"
                className={`${btn.secondary} mr-auto hover:no-underline`}
              >
                See their version
              </a>
              <button type="button" className={btn.secondary} onClick={() => setDialog(null)}>
                Keep writing
              </button>
              <button type="button" className={btn.danger} onClick={() => void save(true)}>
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

/** Every change since the page manager came, what stood there before, and a way back for each. */
function ChangesDialog({
  changes,
  locked,
  onBack,
  onOpen,
  onClose,
}: {
  changes: Change[];
  locked: boolean;
  onBack: (c: Change) => void;
  onOpen: (c: Change) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      title="What changed on this page"
      body="Compared with the day the page manager came. “Original” puts one thing back; the website follows when you save."
      width={720}
      onCancel={onClose}
      footer={
        <button type="button" autoFocus className={btn.secondary} onClick={onClose}>
          Close
        </button>
      }
    >
      {changes.length ? (
        <ul className="m-0 flex max-h-[60vh] list-none flex-col divide-y divide-[#EEF2F7] overflow-y-auto p-0">
          {changes.map((c) => (
            <li key={c.key} className="flex items-start gap-3 py-3 text-[13px]">
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[#062347]">{c.label}</div>
                <div className="mt-1 break-words text-[#64748B]">
                  <span className="font-semibold">Before:</span> {c.before}
                </div>
                <div className="break-words text-[#334155]">
                  <span className="font-semibold">Now:</span> {c.after}
                </div>
              </div>
              <button type="button" className={rowAct.base} onClick={() => onOpen(c)}>
                Go to it
              </button>
              <button
                type="button"
                disabled={locked}
                aria-label={`Original back: ${c.label}`}
                className={rowAct.ok}
                onClick={() => onBack(c)}
              >
                {c.added ? 'Take out' : 'Original'}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[13.5px] text-[#64748B]">Nothing: the page is as it was.</p>
      )}
    </Dialog>
  );
}

const OTHER = 'other';

function RemoveDialog({
  route,
  name,
  path,
  options,
  first,
  onCancel,
  onDone,
}: {
  route: string;
  name: string;
  path: string;
  options: PageEditorOptions;
  /** Where its visitors may go: the page it stands in, or the one it is merged into. */
  first: string;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const listed = options.linkChoices.some((g) => g.pages.some((p) => p.href === first));
  const [to, setTo] = useState(first && !listed ? OTHER : first);
  const [other, setOther] = useState(listed ? '' : first);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog
      title={`Remove “${name}”?`}
      body="It goes out of the menus, the footer, the sitemap and the lists. Its words are kept, and you can bring it back from the list of pages."
      onCancel={onCancel}
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !(to === OTHER ? other.trim() : to)}
            className={btn.danger}
            onClick={async () => {
              setBusy(true);
              setError('');
              const r = await removeSitePage(route, to === OTHER ? other : to).catch(() => null);
              setBusy(false);
              if (r?.ok) onDone(r.message);
              else setError(r?.error ?? 'The page could not be removed. Try again.');
            }}
          >
            {busy ? 'Removing…' : 'Remove'}
          </button>
        </>
      }
    >
      <FormField
        label="Send its visitors to"
        htmlFor="remove-to"
        help={`Whoever opens ${path} goes there, and so does Google.`}
      >
        <select
          id="remove-to"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className={selectCls}
        >
          <option value="">Choose a page</option>
          {options.linkChoices.map((g) => (
            <optgroup key={g.group} label={g.group}>
              {g.pages
                .filter((p) => p.href !== path)
                .map((p) => (
                  <option key={p.href} value={p.href}>
                    {p.label}
                  </option>
                ))}
            </optgroup>
          ))}
          <option value={OTHER}>Another address…</option>
        </select>
      </FormField>
      {to === OTHER ? (
        <FormField label="Address" htmlFor="remove-other">
          <input
            id="remove-other"
            value={other}
            maxLength={500}
            placeholder="/blog/my-post"
            onChange={(e) => setOther(e.target.value)}
            className={inputCls}
          />
        </FormField>
      ) : null}
      {error ? (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
