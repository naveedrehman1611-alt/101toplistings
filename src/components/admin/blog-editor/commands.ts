import type { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection, type EditorState } from '@tiptap/pm/state';
import { dropPoint, insertPoint } from '@tiptap/pm/transform';
import { Fragment, Slice, type Node as PmNode } from '@tiptap/pm/model';
import type { Block } from '@/lib/blog-content';

/** Moves over whole blocks, and puts new ones exactly where the cursor is. */

export type CurrentBlock = { pos: number; index: number; node: PmNode };

/** The top-level block the cursor is in. */
export function currentBlock(state: EditorState): CurrentBlock | null {
  const { $from } = state.selection;
  const index = $from.index(0);
  const node = state.doc.maybeChild(index);
  if (!node) return null;
  return { node, index, pos: $from.depth ? $from.before(1) : $from.pos };
}

/** Swaps the block with its neighbour; nothing else in the article changes. */
export function moveBlock(editor: Editor, dir: -1 | 1): boolean {
  const { state } = editor;
  const cur = currentBlock(state);
  const other = cur && state.doc.maybeChild(cur.index + dir);
  if (!cur || !other || cur.index + dir < 0) return false;
  const to = dir === -1 ? cur.pos - other.nodeSize : cur.pos + other.nodeSize;
  const offset = state.selection.from - cur.pos;
  const tr = state.tr.delete(cur.pos, cur.pos + cur.node.nodeSize).insert(to, cur.node);
  tr.setSelection(
    state.selection instanceof NodeSelection && offset === 0
      ? NodeSelection.create(tr.doc, to)
      : TextSelection.near(tr.doc.resolve(to + offset)),
  );
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}

export function duplicateBlock(editor: Editor) {
  const cur = currentBlock(editor.state);
  if (!cur) return;
  const end = cur.pos + cur.node.nodeSize;
  editor.view.dispatch(editor.state.tr.insert(end, cur.node).scrollIntoView());
}

export function deleteBlock(editor: Editor) {
  const cur = currentBlock(editor.state);
  if (!cur) return;
  editor.view.dispatch(editor.state.tr.delete(cur.pos, cur.pos + cur.node.nodeSize));
  editor.commands.focus();
}

/**
 * Puts blocks at the cursor: in place of an empty line, before or after a line
 * the cursor is at the start or end of, and between the two halves of one it is
 * in the middle of. The cursor goes on to the line after them.
 */
export function insertBlocks(editor: Editor, blocks: Block[], at?: number) {
  const { state } = editor;
  const { schema } = state;
  const nodes = blocks.map((b) => schema.nodeFromJSON(b));
  if (!nodes.length) return;
  const content = Fragment.fromArray(nodes);
  const tr = state.tr;
  let pos: number;

  if (at !== undefined) {
    // Dropped with the mouse: the nearest gap between blocks.
    pos = dropPoint(state.doc, at, new Slice(content, 0, 0)) ?? state.doc.content.size;
  } else {
    if (!(state.selection instanceof NodeSelection)) tr.deleteSelection();
    const { $from, $to } = tr.selection;
    if (tr.selection instanceof NodeSelection) {
      pos = $to.pos;
    } else if ($from.parent.isTextblock && !$from.parent.content.size && $from.depth) {
      pos = $from.before();
      const parent = $from.node(-1);
      // An empty line gives way to the block, unless its list item needs one first.
      if (parent.canReplace($from.index(-1), $from.indexAfter(-1), content)) {
        tr.delete(pos, pos + $from.parent.nodeSize);
      } else pos = $from.after();
    } else {
      const free = insertPoint(tr.doc, $from.pos, nodes[0].type);
      if (free !== null) pos = free;
      else if ($from.parent.isTextblock && !$from.parent.type.spec.code) {
        tr.split($from.pos);
        pos = $from.pos + 1;
      } else pos = $from.after(1);
    }
  }
  tr.insert(pos, content);
  const end = pos + content.size;
  const after = tr.doc.resolve(end);
  if (!after.nodeAfter?.isTextblock) tr.insert(end, schema.nodes.paragraph.create());
  tr.setSelection(TextSelection.near(tr.doc.resolve(end + 1)));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
}

/** Links a phrase wherever it stands in the text. Headings, code and links are left alone. */
export function linkPhrase(editor: Editor, phrase: string, href: string, all: boolean): number {
  const words = phrase.trim();
  if (!words) return 0;
  const { doc, schema } = editor.state;
  const re = new RegExp(
    `(?<![\\p{L}\\p{N}])${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`,
    'giu',
  );
  const found: [number, number][] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'heading' || node.type.spec.code) return false;
    if (!node.isText || node.marks.some((m) => m.type.name === 'link' || m.type.name === 'code')) {
      return true;
    }
    for (const m of (node.text ?? '').matchAll(re)) {
      if (all || !found.length) found.push([pos + m.index, pos + m.index + m[0].length]);
    }
    return true;
  });
  if (!found.length) return 0;
  const tr = editor.state.tr;
  for (const [from, to] of found) tr.addMark(from, to, schema.marks.link.create({ href }));
  editor.view.dispatch(tr);
  return found.length;
}
