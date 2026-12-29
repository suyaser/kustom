import type { DuelBoard } from '@customs/core';
import { joinPitch } from '../groups/pageCopy';
import type { PageGroup } from '../groups/pageGroup';
import { OG_SIZE, siteMetadataBase, tonightImagePath } from '../og/meta';
import { PRODUCT_NAME, tonightShareTitle } from '../og/titles';
import type { Packed } from './facts';
import type { FightLive } from './live';

/** What the page's script starts from, as `window.__FIGHT`. All of it is public. */
export interface FightPage {
  facts: Packed;
  live: FightLive;
  /** The Rift Duel as this visitor sees it. `null`: there is none here, or it could not be read, and the tab is not there. */
  duel: DuelBoard | null;
  /** The browser's own Supabase address and anon key (public by design), and the group its channel names. */
  env: { url: string; key: string; group: string };
}

/**
 * The page as a string. The description and the preview's words and picture are the Tonight page's own
 * (`shareMetadata`, `joinPitch`), so a link in WhatsApp keeps the card it always had.
 */
export function fightDocument(
  group: Pick<PageGroup, 'slug' | 'name'>,
  page: FightPage,
  { build, classic }: { build: string; classic: string },
): string {
  const share = tonightShareTitle(group);
  const about = joinPitch(group.name);
  const picture = new URL(tonightImagePath(group.slug), siteMetadataBase()).toString();
  const version = encodeURIComponent(build);
  const named = (name: string, content: string) => `<meta name="${name}" content="${attribute(content)}">`;
  const og = (name: string, content: string) =>
    `<meta property="og:${name}" content="${attribute(content)}">`;
  // The script is missing: the page of before, not an empty one.
  const lost = attribute(`location.replace(${JSON.stringify(classic)})`);

  return [
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">',
    `<title>${attribute(PRODUCT_NAME)}</title>`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    named('description', about),
    og('title', share),
    og('description', about),
    og('image', picture),
    og('image:type', 'image/png'),
    og('image:width', String(OG_SIZE.width)),
    og('image:height', String(OG_SIZE.height)),
    og('image:alt', share),
    named('twitter:card', 'summary_large_image'),
    named('twitter:title', share),
    named('twitter:description', about),
    named('twitter:image', picture),
    named('twitter:image:alt', share),
    '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/icon.svg" type="image/svg+xml">',
    '<link rel="apple-touch-icon" href="/apple-icon.png">',
    `<link rel="stylesheet" href="/fight/app.css?v=${version}">`,
    '</head><body><div id="app"></div>',
    `<noscript><a href="${attribute(classic)}">Open Kustom without scripts</a></noscript>`,
    `<script>window.__FIGHT=${scriptJson(page)}</script>`,
    `<script src="/fight/app.js?v=${version}" onerror="${lost}"></script>`,
    '</body></html>',
  ].join('\n');
}

const ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Text for an attribute or an element: a group's name is whatever somebody typed. */
function attribute(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);
}

const LINE_SEPARATOR = String.fromCharCode(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029);

/** JSON that is safe inside a `<script>`: a name may hold anything, `</script>` too. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll(LINE_SEPARATOR, '\\u2028')
    .replaceAll(PARAGRAPH_SEPARATOR, '\\u2029');
}
