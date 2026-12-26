import { isOriginalGroup, type PageGroup } from '../groups/pageGroup';
import { viewerIsAdmin } from '../tonight/viewer';
import { currentViewerState } from '../viewer';
import { HOST_PARAM } from './places';

/**
 * Whether the group's front page has taken this page over (`places.ts`). Only the original group's has; every
 * other group keeps its pages. An admin who asks for the page itself (`?host=1`) gets it: what only a host
 * does there has no other place. Everybody else goes to the new one.
 */
export async function hasMoved(
  group: PageGroup,
  query: { [HOST_PARAM]?: string | string[] | undefined },
): Promise<boolean> {
  if (!isOriginalGroup(group)) return false;
  if (query[HOST_PARAM] !== '1') return true;
  return !viewerIsAdmin(await currentViewerState(group.id));
}
