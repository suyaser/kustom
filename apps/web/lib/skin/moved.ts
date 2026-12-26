import { isOriginalGroup, type PageGroup } from '../groups/pageGroup';
import { viewerIsAdmin } from '../tonight/viewer';
import { currentViewerState } from '../viewer';
import { CLASSIC_PARAM, FULL_PARAM, HOST_PARAM, type KeptQuery } from './places';

/**
 * Whether the group's front page has taken this page over (`places.ts`). Only the original group's has; every
 * other group keeps its pages. Whoever asks for the page itself gets it (`?full=1`, `?classic=1`, and for an
 * admin `?host=1`: what only a host does there has no other place). Everybody else goes to the new one.
 */
export async function hasMoved(group: PageGroup, query: KeptQuery): Promise<boolean> {
  if (!isOriginalGroup(group)) return false;
  if (query[FULL_PARAM] === '1' || query[CLASSIC_PARAM] === '1') return false;
  if (query[HOST_PARAM] !== '1') return true;
  return !viewerIsAdmin(await currentViewerState(group.id));
}
