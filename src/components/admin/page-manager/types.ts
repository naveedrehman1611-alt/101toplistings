import type { RefObject } from 'react';
import type { PageData } from '@/lib/custom-page';
import type { MenuRow, NavItem } from '@/lib/nav-tree';
import type { PageEditorOptions } from '@/lib/page-editor-data';
import type { PageListItem } from '@/lib/page-tree';
import type { FixTab } from '@/lib/page-words';
import type { BlogEditorHandle } from '../blog-editor/blog-editor';
import type { Desk } from './desk';

export type Tab = FixTab;
export const TABS: [Tab, string][] = [
  ['content', 'Content'],
  ['faqs', 'FAQs'],
  ['links', 'Interlinks'],
  ['design', 'Design'],
  ['menu', 'Menu'],
  ['seo', 'SEO'],
  ['keywords', 'Keywords'],
  ['ai', 'AI & paste'],
];
/** The tab an address asks for. */
export const tabNamed = (name: string | undefined): Tab =>
  TABS.find(([tab]) => tab === name)?.[0] ?? 'content';

/** What every tab of the page editor works on: one page, held by the editor above it. */
export type TabProps = {
  /** The page's id, or "new" while it has none. */
  id: string;
  page: PageData;
  change: (patch: Partial<PageData>) => void;
  options: PageEditorOptions;
  /** Every page, with this one as it is on screen. */
  tree: PageListItem[];
  /** Its address as it is on screen. */
  path: string;
  live: boolean;
  /** It was live once, so its address is known to visitors. */
  known: boolean;
  /** The header as it will be, and the rows it is made of. */
  nav: NavItem[];
  header: MenuRow[];
  editor: RefObject<BlogEditorHandle | null>;
  /** What the checks say of it, among the other pages. */
  desk: Desk;
  /** Opens a tab with the cursor in one of its fields. */
  open: (tab: Tab, field?: string) => void;
  /** Hands an upload to the save that has to wait for it. */
  track: (work: Promise<unknown>) => void;
};

/** The id of a field, for `open` and for labels. */
export const fieldId = (name: string) => `pm-${name}`;
