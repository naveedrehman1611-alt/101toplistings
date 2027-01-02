import 'server-only';
import { toolHref, type FreeTool } from './free-tools';
import { isRemoved, moved, type Moves } from './moves';
import { SERVICE_PAGES, type ServicePage } from './service-pages';
import { getMoves } from './site-settings';

/**
 * The website's pages as cards, menus and lists should show them: with the name
 * and address they have now, and without the ones removed in Admin → Pages.
 */
export const shownPages = <T extends { path: string; name: string }>(
  list: readonly T[],
  moves: Moves,
): T[] =>
  moves.to.size || moves.names.size
    ? list
        .filter((p) => !isRemoved(p.path, moves))
        .map((p) => ({ ...p, path: moved(p.path, moves), name: moves.names.get(p.path) ?? p.name }))
    : [...list];

/** The same for the free tools. */
export const shownTools = <T extends FreeTool>(tools: readonly T[], moves: Moves): T[] =>
  moves.to.size || moves.names.size
    ? tools
        .filter((t) => !isRemoved(toolHref(t), moves))
        .map((t) => ({
          ...t,
          path: moved(toolHref(t), moves),
          name: moves.names.get(toolHref(t)) ?? t.name,
        }))
    : [...tools];

/** Service pages chosen by what they are in the code, as they are now. */
export async function shownServices(
  pick: (p: ServicePage) => boolean = () => true,
): Promise<ServicePage[]> {
  return shownPages(SERVICE_PAGES.filter(pick), await getMoves());
}
