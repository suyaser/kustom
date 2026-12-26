import { GO_THERE_LABEL, GOING_THERE_LINE } from '@/lib/skin/copy';
import { OpenPlace } from './OpenPlace';

/**
 * An address that has its own card in a link preview (a player, a round) and whose page is now a place on the
 * group's front page (`lib/skin/places.ts`). An HTTP redirect would send WhatsApp and Discord to that page's
 * card, so the answer stays this page, with its own `<title>` and card, and the hop is made here:
 *
 * - a link that was opened: the inline script, before anything is drawn. Raw HTML in a hidden box, as in
 *   `app/layout.tsx`: React never creates it in the browser, so it never warns and never runs twice;
 * - a click inside the app: `OpenPlace`, because an inline script does not run then;
 * - no JavaScript: the link.
 *
 * Both hops replace this address in the history, so Back goes to where the visitor came from.
 */
export function MovedPage({ title, to }: { title: string; to: string }) {
  // The address is built from encoded parts (`places.ts`); `<` is escaped all the same.
  const script = `location.replace(${JSON.stringify(to).replaceAll('<', '\\u003c')})`;
  return (
    <div className="flex-1">
      <div
        hidden
        // biome-ignore lint/security/noDangerouslySetInnerHtml: one call with an escaped address of ours
        dangerouslySetInnerHTML={{ __html: `<script>${script}</script>` }}
      />
      <OpenPlace to={to} />
      <div className="mx-auto flex w-full max-w-[1180px] flex-col items-start gap-4 px-(--gutter) py-10">
        <h1 className="font-display text-xl font-black">{title}</h1>
        <p>{GOING_THERE_LINE}</p>
        <a href={to} className="skin-go">
          {GO_THERE_LABEL}
        </a>
      </div>
    </div>
  );
}
