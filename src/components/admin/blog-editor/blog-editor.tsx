'use client';

import {
  useDeferredValue,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import { Extension, type Editor } from '@tiptap/core';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import { TextAlign } from '@tiptap/extension-text-align';
import { Color, TextStyle } from '@tiptap/extension-text-style';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { Placeholder } from '@tiptap/extensions';
import Suggestion from '@tiptap/suggestion';
import { common, createLowlight } from 'lowlight';
import { KeywordPanel, LinkPanel } from '@/components/admin/markdown-editor';
import { safeHref } from '@/components/markdown';
import { PostBody, type BodyExtras } from '@/components/blog/post-body';
import { TEXT_COLOURS, parseContent, type Block, type Doc } from '@/lib/blog-content';
import { deleteBlogSnippet, type EditorImage, type Snippet } from '@/lib/blog-editor-actions';
import { useDialog } from '../dialog';
import { toast } from '../toaster';
import {
  BlockMenu,
  blockItems,
  matching,
  type BlockItem,
  type MenuHandle,
  type OpenDialog,
} from './block-menu';
import {
  currentBlock,
  deleteBlock,
  duplicateBlock,
  insertBlocks,
  linkPhrase,
  moveBlock,
} from './commands';
import { ImageDialog, type PickedImage } from './image-dialog';
import { errorText, sendImage } from './images';
import { EmbedDialog, ListingDialog, SnippetDialog } from './insert-dialogs';
import {
  BLOCK_NODES,
  EditorContext,
  imageAttrs,
  type PageBlockChoices,
  type Uploads,
} from './nodes';
import { cleanPastedHtml } from './paste';

const lowlight = createLowlight(common);
const LANGUAGES = [
  'json',
  'xml',
  'css',
  'javascript',
  'typescript',
  'php',
  'python',
  'bash',
  'sql',
];
const LANGUAGE_NAME: Record<string, string> = { json: 'JSON', xml: 'HTML', css: 'CSS', sql: 'SQL' };

type Slash = {
  query: string;
  range: { from: number; to: number };
  rect: DOMRect | null;
};

export type BlogEditorHandle = {
  /** The article as it stands, once every picture has arrived. */
  read: () => Promise<Doc>;
  /** Puts the cursor on the n-th heading and brings it into view. */
  goToHeading: (n: number) => void;
  /** Brings the n-th block into view and chooses it. */
  goToBlock: (n: number) => void;
  /** Moves the n-th block one place, removes it, or changes its settings. */
  moveBlock: (n: number, dir: -1 | 1) => void;
  removeBlock: (n: number) => void;
  setBlock: (n: number, attrs: Record<string, unknown>) => void;
  /** Puts a block at the end. */
  addBlock: (b: Block) => void;
  /** Puts another article in place of this one; Undo brings this one back. */
  replace: (doc: Doc) => void;
  undo: () => void;
};

/** The n-th block of the article and where it starts. */
function blockAt(e: Editor, n: number) {
  const node = e.state.doc.maybeChild(n);
  if (!node) return null;
  let pos = 0;
  for (let i = 0; i < n; i++) pos += e.state.doc.child(i).nodeSize;
  return { node, pos };
}

/**
 * The blog's writing screen: the article looks as it will on the site, and
 * pictures and blocks go in where the cursor is. It keeps its own state; the
 * form reads the article through `ref` when it saves.
 */
export function BlogEditor({
  initial,
  snippets: savedSnippets,
  extras,
  onChange,
  page,
  ref,
}: {
  initial: Doc;
  snippets: Snippet[];
  extras: BodyExtras;
  /** The article after each change, and the heading the cursor is under (-1 for none). */
  onChange: (doc: Doc, heading: number) => void;
  /** Set for a page: the blocks only a page has, and what they choose from. */
  page?: PageBlockChoices;
  ref?: Ref<BlogEditorHandle>;
}) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [slash, setSlash] = useState<Slash | null>(null);
  const [panel, setPanel] = useState<null | 'link' | 'keyword' | 'blocks' | 'colour'>(null);
  const [preview, setPreview] = useState<Doc | null>(null);
  const [snippets, setSnippets] = useState(savedSnippets);
  const { ask, node: askNode } = useDialog();
  const menu = useRef<MenuHandle>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const pending = useRef(new Set<Promise<unknown>>());
  const slashOpen = useRef(false);
  const editorRef = useRef<Editor | null>(null);

  const [uploads] = useState<Uploads>(() => {
    const preview = new Map<string, string>();
    const done = new Map<string, EditorImage>();
    return {
      preview,
      done,
      start(file) {
        const uploadId = crypto.randomUUID();
        preview.set(uploadId, URL.createObjectURL(file));
        const work = sendImage(file).then((image) => {
          done.set(uploadId, image);
          return image;
        });
        return { uploadId, work };
      },
    };
  });
  useEffect(
    () => () => {
      uploads.preview.forEach((u) => URL.revokeObjectURL(u));
    },
    [uploads],
  );

  /** Every upload is waited for by read(), whoever started it. */
  const tracked = useMemo<Uploads>(
    () => ({
      ...uploads,
      start(file) {
        const job = uploads.start(file);
        const settled = job.work.then(
          (image) => {
            replaceUpload(editorRef.current, job.uploadId, image);
          },
          (e) => {
            toast(errorText(e), { tone: 'error' });
          },
        );
        pending.current.add(settled);
        void settled.finally(() => pending.current.delete(settled));
        return job;
      },
    }),
    [uploads],
  );

  function placeFiles(files: File[], at?: number) {
    let pos = at;
    for (const file of files) {
      const job = tracked.start(file);
      const editor = editorRef.current;
      if (!editor) return;
      insertBlocks(editor, [{ type: 'image', attrs: { uploadId: job.uploadId } }], pos);
      // The next of several goes under the one just placed.
      pos = undefined;
      job.work.catch(() => removeUpload(editorRef.current, job.uploadId));
    }
  }
  const place = useRef(placeFiles);
  useEffect(() => {
    place.current = placeFiles;
  });

  const editor = useEditor({
    // The page is rendered on the server first; the editor starts in the browser.
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        codeBlock: false,
        dropcursor: { color: '#0C8226', width: 3 },
        link: {
          openOnClick: false,
          defaultProtocol: 'https',
          HTMLAttributes: { target: null, rel: null },
          isAllowedUri: (url) => Boolean(safeHref(url)),
        },
      }),
      CodeBlockLowlight.configure({ lowlight, defaultLanguage: 'json' }),
      TableKit.configure({ table: { resizable: false } }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
        alignments: ['left', 'center', 'right'],
      }),
      TextStyle,
      Color,
      Placeholder.configure({
        placeholder: ({ node }) =>
          node.type.name === 'heading' ? 'Heading' : 'Write here, or type / for blocks',
      }),
      ...BLOCK_NODES,
      Extension.create({
        name: 'blogKeys',
        addKeyboardShortcuts() {
          return {
            'Alt-ArrowUp': () => moveBlock(this.editor, -1),
            'Alt-ArrowDown': () => moveBlock(this.editor, 1),
          };
        },
      }),
      Extension.create({
        name: 'slashMenu',
        addProseMirrorPlugins() {
          return [
            Suggestion({
              editor: this.editor,
              char: '/',
              allowSpaces: false,
              allow: ({ state, range }) => {
                const { parent } = state.doc.resolve(range.from);
                return parent.type.name === 'paragraph';
              },
              items: () => [],
              render: () => ({
                onStart: (p) => {
                  slashOpen.current = true;
                  setSlash({ query: p.query, range: p.range, rect: p.clientRect?.() ?? null });
                },
                onUpdate: (p) =>
                  setSlash({ query: p.query, range: p.range, rect: p.clientRect?.() ?? null }),
                onExit: () => {
                  slashOpen.current = false;
                  setSlash(null);
                },
                onKeyDown: ({ event }) => {
                  if (event.key === 'Escape') {
                    slashOpen.current = false;
                    setSlash(null);
                    return true;
                  }
                  return slashOpen.current && Boolean(menu.current?.onKey(event.key));
                },
              }),
            }),
          ];
        },
      }),
    ],
    content: initial.content.length ? initial : undefined,
    editorProps: {
      attributes: {
        class: 'article-body min-h-[420px] px-7 py-6 outline-none',
        'aria-label': 'Article',
        role: 'textbox',
        'aria-multiline': 'true',
      },
      transformPastedHTML: cleanPastedHtml,
      handlePaste: (_view, event) => {
        const files = imagesIn(event.clipboardData);
        // Word sends a picture of the copied text along with the text itself.
        const html = event.clipboardData?.getData('text/html') ?? '';
        const words = new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim();
        if (!files.length || words) return false;
        place.current(files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = moved ? [] : imagesIn(event.dataTransfer);
        if (!files.length) {
          if (!moved && event.dataTransfer?.files.length) {
            event.preventDefault();
            toast('Only JPEG, PNG, WebP, GIF or AVIF pictures can be dropped here.', {
              tone: 'error',
            });
            return true;
          }
          return false;
        }
        event.preventDefault();
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        place.current(files, at);
        return true;
      },
    },
    onCreate: ({ editor: e }) => {
      editorRef.current = e;
      report(e);
    },
    onUpdate: ({ editor: e }) => {
      report(e);
      // Tells the form there is something to save.
      wrap.current?.dispatchEvent(new Event('input', { bubbles: true }));
    },
    onSelectionUpdate: ({ editor: e }) => report(e),
  });

  function report(e: Editor) {
    let heading = -1;
    e.state.doc.forEach((n, pos) => {
      if (n.type.name === 'heading' && n.content.size && pos <= e.state.selection.from) heading++;
    });
    onChange(e.getJSON() as Doc, heading);
  }

  useImperativeHandle(
    ref,
    () => ({
      async read() {
        while (pending.current.size) await Promise.allSettled([...pending.current]);
        return (editorRef.current?.getJSON() as Doc | undefined) ?? initial;
      },
      goToHeading(n) {
        const e = editorRef.current;
        if (!e) return;
        setPreview(null);
        let at = -1;
        let seen = 0;
        e.state.doc.forEach((node, pos) => {
          if (node.type.name === 'heading' && node.content.size && seen++ === n) at = pos;
        });
        if (at < 0) return;
        e.commands.setTextSelection(at + 1);
        requestAnimationFrame(() => {
          (e.view.nodeDOM(at) as HTMLElement | null)?.scrollIntoView({
            block: 'center',
            behavior: 'smooth',
          });
        });
      },
      goToBlock(n) {
        const e = editorRef.current;
        const at = e && blockAt(e, n);
        if (!e || !at) return;
        setPreview(null);
        if (at.node.isAtom) e.commands.setNodeSelection(at.pos);
        else e.commands.setTextSelection(at.pos + 1);
        requestAnimationFrame(() => {
          const dom = e.view.nodeDOM(at.pos) as HTMLElement | null;
          dom?.scrollIntoView({ block: 'center', behavior: 'smooth' });
          // A block with fields of its own is typed in there, not in the text.
          const input = at.node.isAtom ? dom?.querySelector<HTMLElement>('input, textarea') : null;
          if (input) input.focus({ preventScroll: true });
          else e.view.focus();
        });
      },
      moveBlock(n, dir) {
        const e = editorRef.current;
        const at = e && blockAt(e, n);
        const other = e && blockAt(e, n + dir);
        if (!e || !at || !other) return;
        const to = dir === -1 ? other.pos : at.pos + other.node.nodeSize;
        e.view.dispatch(e.state.tr.delete(at.pos, at.pos + at.node.nodeSize).insert(to, at.node));
      },
      removeBlock(n) {
        const e = editorRef.current;
        const at = e && blockAt(e, n);
        if (e && at) e.view.dispatch(e.state.tr.delete(at.pos, at.pos + at.node.nodeSize));
      },
      setBlock(n, attrs) {
        const e = editorRef.current;
        const at = e && blockAt(e, n);
        if (e && at) {
          e.view.dispatch(e.state.tr.setNodeMarkup(at.pos, null, { ...at.node.attrs, ...attrs }));
        }
      },
      addBlock(b) {
        const e = editorRef.current;
        if (!e) return;
        const node = e.schema.nodeFromJSON(b);
        const last = e.state.doc.lastChild;
        // The empty line the editor keeps at the end stays under the new block.
        const end = e.state.doc.content.size;
        const at = last?.isTextblock && !last.content.size ? end - last.nodeSize : end;
        e.view.dispatch(e.state.tr.insert(at, node));
      },
      replace(doc) {
        editorRef.current?.commands.setContent(doc);
      },
      undo() {
        editorRef.current?.commands.undo();
      },
    }),
    [initial],
  );

  // Typing "/" can scroll the page, and so can the reader: the list stays by its line.
  const slashAt = slash?.range.from;
  useEffect(() => {
    if (slashAt === undefined) return;
    const follow = () => {
      const e = editorRef.current;
      if (!e || e.isDestroyed || slashAt > e.state.doc.content.size) return;
      const c = e.view.coordsAtPos(slashAt);
      const rect = new DOMRect(c.left, c.top, 0, c.bottom - c.top);
      setSlash((old) => old && { ...old, rect });
    };
    const frame = requestAnimationFrame(follow);
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
    };
  }, [slashAt]);

  const forPage = Boolean(page);
  const items = useMemo(() => blockItems(setDialog, snippets, forPage), [snippets, forPage]);
  const slashQuery = useDeferredValue(slash?.query ?? '');

  if (!editor) {
    return (
      <div className="grid min-h-[480px] place-items-center rounded-xl border border-[#E2E8F0] bg-white text-sm text-[#64748B]">
        Opening the editor…
      </div>
    );
  }

  function pick(i: BlockItem, range?: Slash['range']) {
    if (!editor) return;
    if (range) editor.chain().focus().deleteRange(range).run();
    setPanel(null);
    i.run(editor);
  }

  function picked(p: PickedImage) {
    setDialog(null);
    if (!editor) return;
    if ('file' in p) placeFiles([p.file]);
    else {
      insertBlocks(editor, [
        { type: 'image', attrs: { ...imageAttrs(p.image), alt: p.image.alt } },
      ]);
    }
  }

  function removeSnippet(s: Snippet) {
    ask({
      title: `Delete the saved block “${s.name}”?`,
      body: 'Posts that already use it keep their copy.',
      ok: 'Delete',
      danger: true,
      onOk: () => {
        void deleteBlogSnippet(s.id).then(
          (r) => {
            if (r.ok) setSnippets((list) => list.filter((x) => x.id !== s.id));
            else toast(r.error, { tone: 'error' });
          },
          () => toast('The block could not be deleted. Try again.', { tone: 'error' }),
        );
      },
    });
  }

  const selection = () => {
    const { from, to } = editor.state.selection;
    return editor.state.doc.textBetween(from, to, ' ');
  };

  return (
    <EditorContext value={{ uploads: tracked, extras, page }}>
      <div
        ref={wrap}
        // Enter in a block's own field would otherwise send the whole form.
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.target as Element).tagName === 'INPUT') e.preventDefault();
        }}
        className="rounded-xl border border-[#E2E8F0] bg-white"
      >
        <Toolbar
          editor={editor}
          panel={panel}
          setPanel={setPanel}
          previewing={Boolean(preview)}
          onPreview={() => setPreview(preview ? null : parseContent(editor.getJSON()))}
          open={setDialog}
          table={items.find((i) => i.label === 'Table')}
        >
          {panel === 'blocks' ? (
            <div className="absolute top-full right-0 z-20 mt-1">
              <BlockMenu items={items} onPick={(i) => pick(i)} onDelete={removeSnippet} />
            </div>
          ) : null}
        </Toolbar>

        {panel === 'link' ? (
          <LinkPanel
            initialText={selection()}
            onCancel={() => setPanel(null)}
            onInsert={(text, href) => {
              const safe = safeHref(href);
              if (!safe) return;
              if (selection() === text && text) {
                editor.chain().focus().setLink({ href: safe }).run();
              } else {
                editor
                  .chain()
                  .focus()
                  .insertContent({
                    type: 'text',
                    text,
                    marks: [{ type: 'link', attrs: { href: safe } }],
                  })
                  .run();
              }
              setPanel(null);
            }}
          />
        ) : null}
        {panel === 'keyword' ? (
          <KeywordPanel
            initialKeyword={selection().trim()}
            onCancel={() => setPanel(null)}
            onApply={(keyword, href, all) => {
              const safe = safeHref(href);
              return safe ? linkPhrase(editor, keyword, safe, all) : 0;
            }}
          />
        ) : null}

        <div className={preview ? 'hidden' : undefined}>
          <EditorContent editor={editor} />
        </div>
        {preview ? (
          <div className="px-7 py-6">
            {preview.content.length ? (
              <PostBody
                doc={preview}
                extras={{
                  ...extras,
                  preview: true,
                  // The real card is made on the page; its name is enough here.
                  listings: Object.fromEntries(
                    listingBlocks(preview).map((l) => [
                      String(l.attrs?.id),
                      {
                        slug: '',
                        name: String(l.attrs?.name),
                        place: '',
                        category: '',
                        logo: null,
                        rating: '',
                      },
                    ]),
                  ),
                }}
              />
            ) : (
              <p className="text-sm text-[#64748B]">Nothing to preview yet.</p>
            )}
          </div>
        ) : null}
      </div>

      {slash ? (
        <div className="fixed z-[60]" style={menuPlace(slash.rect)}>
          <BlockMenu
            key={slashQuery}
            ref={menu}
            items={matching(items, slashQuery)}
            onPick={(i) => pick(i, slash.range)}
          />
        </div>
      ) : null}

      {dialog?.kind === 'image' ? (
        <ImageDialog title="Add a picture" onDone={picked} onCancel={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === 'embed' ? (
        <EmbedDialog
          kind={dialog.embed}
          onCancel={() => setDialog(null)}
          onInsert={(url) => {
            setDialog(null);
            insertBlocks(editor, [{ type: 'embed', attrs: { url } }]);
          }}
        />
      ) : null}
      {dialog?.kind === 'listing' ? (
        <ListingDialog
          onCancel={() => setDialog(null)}
          onInsert={(l) => {
            setDialog(null);
            insertBlocks(editor, [{ type: 'listing', attrs: { id: l.id, name: l.name } }]);
          }}
        />
      ) : null}
      {dialog?.kind === 'snippet' ? (
        <SnippetDialog
          block={dialog.block}
          onCancel={() => setDialog(null)}
          onSaved={(s) => {
            setDialog(null);
            setSnippets((list) => [...list, s]);
            toast(`Saved “${s.name}”. Find it under Saved blocks.`);
          }}
        />
      ) : null}
      {askNode}
    </EditorContext>
  );
}

function listingBlocks(doc: Doc): Block[] {
  const out: Block[] = [];
  const look = (list: Block[] = []) => {
    for (const b of list) {
      if (b.type === 'listing') out.push(b);
      look(b.content);
    }
  };
  look(doc.content);
  return out;
}

const imagesIn = (data: DataTransfer | null) =>
  [...(data?.files ?? [])].filter((f) => /^image\/(jpeg|png|webp|gif|avif)$/.test(f.type));

/** Finds the block an upload belongs to; it may have moved, or be gone. */
function onUpload(
  editor: Editor | null,
  uploadId: string,
  run: (editor: Editor, pos: number) => void,
) {
  if (!editor || editor.isDestroyed) return;
  let at = -1;
  editor.state.doc.descendants((n, pos) => {
    if (n.attrs.uploadId === uploadId) at = pos;
  });
  if (at >= 0) run(editor, at);
}

function replaceUpload(editor: Editor | null, uploadId: string, image: EditorImage) {
  onUpload(editor, uploadId, (e, pos) => {
    const node = e.state.doc.nodeAt(pos);
    e.view.dispatch(
      e.state.tr
        .setNodeMarkup(pos, null, { ...node?.attrs, ...imageAttrs(image) })
        // Not a step of its own to undo: undo takes the picture out.
        .setMeta('addToHistory', false),
    );
  });
}

function removeUpload(editor: Editor | null, uploadId: string) {
  onUpload(editor, uploadId, (e, pos) => {
    // A failed replacement has put its old picture back already.
    if (e.state.doc.nodeAt(pos)?.attrs.id) return;
    e.view.dispatch(e.state.tr.delete(pos, pos + 1).setMeta('addToHistory', false));
  });
}

/** Under the "/" when there is room, otherwise above it. */
function menuPlace(rect: DOMRect | null): React.CSSProperties {
  if (!rect) return { left: 0, top: 0 };
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - 272));
  return rect.bottom + 330 > window.innerHeight && rect.top > 330
    ? { left, bottom: window.innerHeight - rect.top + 6 }
    : { left, top: rect.bottom + 6 };
}

// ---------------------------------------------------------------------------

type PanelName = null | 'link' | 'keyword' | 'blocks' | 'colour';

function Toolbar({
  editor,
  panel,
  setPanel,
  previewing,
  onPreview,
  open,
  table,
  children,
}: {
  editor: Editor;
  panel: PanelName;
  setPanel: (p: PanelName) => void;
  previewing: boolean;
  onPreview: () => void;
  open: (d: OpenDialog) => void;
  table?: BlockItem;
  children: ReactNode;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const cur = currentBlock(e.state);
      return {
        undo: e.can().undo(),
        redo: e.can().redo(),
        h: [2, 3, 4].find((level) => e.isActive('heading', { level })) ?? 0,
        bold: e.isActive('bold'),
        italic: e.isActive('italic'),
        underline: e.isActive('underline'),
        colour: (e.getAttributes('textStyle').color as string | undefined) ?? '',
        align: ['center', 'right'].find((a) => e.isActive({ textAlign: a })) ?? 'left',
        bullet: e.isActive('bulletList'),
        ordered: e.isActive('orderedList'),
        quote: e.isActive('blockquote'),
        link: e.isActive('link'),
        table: e.isActive('table'),
        code: e.isActive('codeBlock'),
        language: (e.getAttributes('codeBlock').language as string | undefined) ?? '',
        first: !cur || cur.index === 0,
        last: !cur || cur.index >= e.state.doc.childCount - 1,
      };
    },
  });
  const run = () => editor.chain().focus();
  const toggle = (p: PanelName) => setPanel(panel === p ? null : p);

  const button = (
    label: ReactNode,
    title: string,
    onClick: () => void,
    o: { on?: boolean; off?: boolean; cls?: string } = {},
  ) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={o.on}
      disabled={o.off || previewing}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`h-8 min-w-8 cursor-pointer rounded-md border-0 bg-transparent px-2 text-[13px] whitespace-nowrap text-[#062347] hover:bg-white disabled:cursor-default disabled:opacity-40 aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:shadow-xs ${o.cls ?? ''}`}
    >
      {label}
    </button>
  );
  const line = <span aria-hidden className="mx-1 h-5 w-px bg-[#CBD5E1]" />;
  const pickCls =
    'h-8 cursor-pointer rounded-md border-0 bg-transparent px-1.5 text-[13px] text-[#062347] hover:bg-white disabled:opacity-40';

  return (
    <div className="relative top-0 z-10 rounded-t-xl border-b border-[#E2E8F0] bg-[#EFF4FF] md:sticky">
      <div
        role="toolbar"
        aria-label="Formatting"
        className="relative flex flex-wrap items-center gap-0.5 p-1.5"
      >
        {button('↶ Undo', 'Undo', () => run().undo().run(), { off: !s.undo })}
        {button('↷ Redo', 'Redo', () => run().redo().run(), { off: !s.redo })}
        {line}
        {button('Paragraph', 'Paragraph', () => run().setParagraph().run(), { on: !s.h })}
        {([2, 3, 4] as const).map((level) => (
          <span key={level}>
            {button(`H${level}`, `Heading ${level}`, () => run().toggleHeading({ level }).run(), {
              on: s.h === level,
            })}
          </span>
        ))}
        {line}
        {button('B', 'Bold', () => run().toggleBold().run(), { on: s.bold, cls: 'font-bold' })}
        {button('I', 'Italic', () => run().toggleItalic().run(), { on: s.italic, cls: 'italic' })}
        {button('U', 'Underline', () => run().toggleUnderline().run(), {
          on: s.underline,
          cls: 'underline',
        })}
        <span className="relative">
          {button(
            <span style={{ color: s.colour || undefined }}>Text colour ▾</span>,
            'Text colour',
            () => toggle('colour'),
            { on: panel === 'colour' },
          )}
          {panel === 'colour' ? (
            <span className="absolute top-full left-0 z-20 mt-1 grid w-40 rounded-lg border border-[#E2E8F0] bg-white p-1 shadow-lg">
              {[{ name: 'Normal', value: '' }, ...TEXT_COLOURS].map((c) => (
                <button
                  key={c.name}
                  type="button"
                  aria-pressed={s.colour === c.value}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (c.value) run().setColor(c.value).run();
                    else run().unsetColor().run();
                    setPanel(null);
                  }}
                  style={{ color: c.value || '#062347' }}
                  className="cursor-pointer rounded border-0 bg-transparent px-2 py-1 text-left text-[13px] font-semibold hover:bg-[#F1F5F9] aria-pressed:bg-[#EFF4FF]"
                >
                  {c.name}
                </button>
              ))}
            </span>
          ) : null}
        </span>
        <select
          aria-label="Alignment"
          value={s.align}
          disabled={previewing}
          onChange={(e) => run().setTextAlign(e.target.value).run()}
          className={pickCls}
        >
          <option value="left">Align left</option>
          <option value="center">Align centre</option>
          <option value="right">Align right</option>
        </select>
        {line}
        {button('• List', 'Bulleted list', () => run().toggleBulletList().run(), { on: s.bullet })}
        {button('1. List', 'Numbered list', () => run().toggleOrderedList().run(), {
          on: s.ordered,
        })}
        {button('❝ Quote', 'Quote', () => run().toggleBlockquote().run(), { on: s.quote })}
        {line}
        {s.link
          ? button(
              'Remove link',
              'Remove link',
              () => run().extendMarkRange('link').unsetLink().run(),
              { on: true },
            )
          : button('Link', 'Link the selected text', () => toggle('link'), {
              on: panel === 'link',
            })}
        {button('Link keyword', 'Link a keyword wherever it appears', () => toggle('keyword'), {
          on: panel === 'keyword',
        })}
        {line}
        {button('Image', 'Add a picture', () => open({ kind: 'image' }))}
        {button('Video', 'Add a video', () => open({ kind: 'embed', embed: 'video' }))}
        {button('Table', 'Add a table', () => table?.run(editor))}
        {button('+ Block ▾', 'Add a block', () => toggle('blocks'), { on: panel === 'blocks' })}
        <button
          type="button"
          aria-pressed={previewing}
          onClick={() => {
            setPanel(null);
            onPreview();
          }}
          className="ml-auto h-8 cursor-pointer rounded-md border-0 bg-transparent px-2 text-[13px] font-semibold text-[#062347] hover:bg-white"
        >
          {previewing ? 'Back to writing' : 'Preview'}
        </button>
        {children}
      </div>
      <div
        role="toolbar"
        aria-label="This block"
        className="flex flex-wrap items-center gap-0.5 border-t border-[#DCE6F7] px-1.5 py-1 text-[12.5px] text-[#475569]"
      >
        <span className="px-1.5">This block:</span>
        {button('↑ Up', 'Move block up (Alt + ↑)', () => moveBlock(editor, -1), { off: s.first })}
        {button('↓ Down', 'Move block down (Alt + ↓)', () => moveBlock(editor, 1), {
          off: s.last,
        })}
        {button('Duplicate', 'Duplicate block', () => duplicateBlock(editor))}
        {button('Save for reuse', 'Save as a reusable block', () => {
          const cur = currentBlock(editor.state);
          if (cur) open({ kind: 'snippet', block: cur.node.toJSON() as Block });
        })}
        {button('Delete', 'Delete block', () => deleteBlock(editor))}
        {s.table ? (
          <>
            {line}
            {button('+ Row', 'Add a row below', () => run().addRowAfter().run())}
            {button('+ Column', 'Add a column to the right', () => run().addColumnAfter().run())}
            {button('− Row', 'Delete this row', () => run().deleteRow().run())}
            {button('− Column', 'Delete this column', () => run().deleteColumn().run())}
            {button('Header row', 'Header row on or off', () => run().toggleHeaderRow().run())}
          </>
        ) : null}
        {s.code ? (
          <select
            aria-label="Code language"
            value={s.language}
            onChange={(e) =>
              run()
                .updateAttributes('codeBlock', { language: e.target.value || null })
                .run()
            }
            className={pickCls}
          >
            <option value="">Plain text</option>
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {LANGUAGE_NAME[l] ?? l[0].toUpperCase() + l.slice(1)}
              </option>
            ))}
          </select>
        ) : null}
      </div>
    </div>
  );
}
