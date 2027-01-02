import type { Change, SiteData, SiteSpec } from '@/lib/site-edit';
import type { SitePageToEdit } from '@/lib/site-editor-data';
import type { PageEditorOptions } from '@/lib/page-editor-data';
import type { Desk } from './desk';
import type { Tab } from './types';

/** What every tab works on for a page of the website: the page, held by the editor above it. */
export type SiteTabProps = {
  spec: SiteSpec;
  data: SiteData;
  original: SiteData;
  changes: Change[];
  /** `anew` when values are replaced from outside the field that shows them. */
  edit: (next: (d: SiteData) => SiteData, anew?: boolean) => void;
  page: SitePageToEdit;
  options: PageEditorOptions;
  /** Goes up when text is replaced from outside, so that the writing boxes start again. */
  anew: number;
  /** What the checks say of it, among the other pages. */
  desk: Desk;
  /** Opens a tab with the cursor in one of its fields. */
  open: (tab: Tab, field?: string) => void;
  /** Hands an upload to the save that has to wait for it. */
  track: (work: Promise<unknown>) => void;
};
