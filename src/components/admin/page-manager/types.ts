import type { RefObject } from 'react';
import type { PageData } from '@/lib/custom-page';
import type { MenuRow, NavItem } from '@/lib/nav-tree';
import type { PageEditorOptions } from '@/lib/page-editor-data';
import type { PageListItem } from '@/lib/page-tree';
import type { BlogEditorHandle } from '../blog-editor/blog-editor';

export type Tab = 'content' | 'faqs' | 'links' | 'design' | 'menu' | 'seo';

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
  /** Opens a tab with the cursor in one of its fields. */
  open: (tab: Tab, field?: string) => void;
  /** Hands an upload to the save that has to wait for it. */
  track: (work: Promise<unknown>) => void;
};

/** The id of a field, for `open` and for labels. */
export const fieldId = (name: string) => `pm-${name}`;
