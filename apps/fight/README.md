# Fight Night, the source

This is the source of the original group's front page (`/g/customs`) and of the small window that opens from it.
The other pages under `/g/customs/...` are ordinary Next.js code in `apps/web`.

It is built here into one script and one style sheet. Both are committed in `apps/web/public/fight`, next to the
pictures, fonts and sounds. Vercel does not run this build, it serves what is committed.

## Change something

```
pnpm install
pnpm --filter fight build       # writes public/fight/app.js, app.css and lib/fight/build.ts
pnpm --filter web dev           # http://localhost:3000/g/customs
pnpm --filter fight typecheck
pnpm --filter fight check       # fails when the committed files were not built from this source
```

Commit the source and the three built files together. `build.ts` gets a new number with every change, so no browser
keeps an old script.

## Where is what

| Place | What |
| --- | --- |
| `app.tsx` | The start: which page is shown. |
| `live.tsx` | The line to the server while the page is open: `/fight/state`, `/fight/data` and the Realtime channel. |
| `night.ts` | The state of the evening (quiet, lobby, teams, round on, result). Page and window read the same one. |
| `pages/` | Tonight, Fighters, You, Picks, Lanes, Fearless, Nights, Belt. The styles are next to them. |
| `corner/` | The small window. |
| `booth/` | Throwing tomatoes at a poster, after you got killed. |
| `ui/` | The bar, the foot, faces, posters. `paint.tsx` draws paper, tape and ink on a canvas once, then it is only moved. |
| `sound/` | Which sound plays when. |
| `data/facts.ts` | Unpacks what `apps/web/lib/fight/facts.ts` sends, and works everything out from those rounds. |
| `data/doms.ts`, `data/laps.ts` | The best of each lane, and the Fearless rounds. Why they count the way they do: `docs/04-decisions.md`. |
| `data/me.ts` | Who is looking: whoever is signed in, or the name somebody pressed once. |

`data/facts.json` is empty on purpose. Real rounds come from the server and stay out of the repo.

Pictures, fonts and sounds have no other source: the files in `public/fight` are it, and their credits lie next to
them. The browser tests this was checked with run on one computer against a pretend server and are not in the repo.

## Rules it keeps

- Nothing here reads the League client, the running game or champion select. The page knows what the server knows.
- While a round is on, the window does not move or make a sound by itself.
- The Board, its rating and the teams come from `packages/core`. The ladder of a lane is a number of its own: it is
  worked out in the browser and written nowhere.
- Only somebody themself sees their own number below zero.
