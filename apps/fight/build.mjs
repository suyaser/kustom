/**
 * Builds the original group's front page (`/g/customs`): `pnpm --filter fight build`.
 *
 * It writes one script and one style sheet to `apps/web/public/fight`, next to the pictures, fonts and
 * sounds that live there for good, and a new stamp to `apps/web/lib/fight/build.ts`, so that no browser
 * keeps an old script. Vercel does not run this: commit what it wrote together with your change.
 *
 * With `--check` (`pnpm --filter fight check`) it writes nothing and fails when the committed files were not built from this source.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '../web');
const OUT = join(WEB, 'public/fight');
const STAMP = join(WEB, 'lib/fight/build.ts');

const result = await build({
  absWorkingDir: HERE,
  entryPoints: ['app.tsx'],
  bundle: true,
  write: false,
  outdir: 'out',
  minify: true,
  format: 'iife',
  target: 'es2022',
  jsx: 'automatic',
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
  external: ['*.woff2', '*.webp'],
  logLevel: 'warning',
});
const output = (end) => result.outputFiles.find((file) => file.path.endsWith(end)).text;

/** The style sheets name a picture by its place in this source. In `public/fight` the folders are the same. */
const FOLDERS = ['', 'pages/', 'corner/', 'booth/', 'ui/', 'duel/', 'corner/tex/', 'ui/tex/'];
function picture(name) {
  const bare = name.replace(/^(\.{1,2}\/)+/, '');
  const folder = FOLDERS.find((candidate) => existsSync(join(OUT, candidate + bare)));
  if (folder === undefined) throw new Error(`No such picture in apps/web/public/fight: ${name}`);
  return `/fight/${folder}${bare}`;
}
const js = output('.js');
const css = output('.css').replace(/url\("?([^")]+\.webp)"?\)/g, (_, name) => `url(${picture(name)})`);

/** The faces. The page is drawn on canvases too, so it waits for them (`block`) instead of swapping. */
const EXT = 'U+0100-02BA,U+02BD-02C5,U+1E00-1E9F,U+1EF2-1EFF';
const ANY = 'font-weight:900;font-stretch:50% 150%;';
const ARC = 'font-weight:400 900;font-stretch:62% 125%;';
const face = (family, file, axes = '', range = '') =>
  `@font-face{font-family:${family};src:url(/fight/fonts/${file}) format('woff2');font-display:block;${axes}${
    range ? `unicode-range:${range}` : ''
  }}`;
const faces = [
  face('Any', 'any-latin.woff2', ANY),
  face('Any', 'any-latin-ext.woff2', ANY, EXT),
  face('Arc', 'arc-latin.woff2', ARC),
  face('Arc', 'arc-latin-ext.woff2', ARC, EXT),
  face('Box', 'box.woff2'),
].join('');

const id = createHash('sha1').update(js).update(css).digest('hex').slice(0, 10);
const files = [
  [join(OUT, 'app.js'), js],
  [join(OUT, 'app.css'), faces + css],
  [
    STAMP,
    `/** Written by the build of the fight night page: a new number whenever its script or style changes. */\nexport const BUILD = '${id}';\n`,
  ],
];

if (process.argv.includes('--check')) {
  // A checkout on Windows may have other line ends than the build wrote.
  const plain = (text) => text.replaceAll('\r\n', '\n');
  const old = files.filter(
    ([path, text]) => !existsSync(path) || plain(readFileSync(path, 'utf8')) !== plain(text),
  );
  if (old.length > 0) {
    console.error(`Not built from this source: ${old.map(([path]) => path).join(', ')}`);
    console.error('Run `pnpm --filter fight build` and commit what it wrote.');
    process.exit(1);
  }
  console.log(`${id}: what is committed was built from this source.`);
} else {
  for (const [path, text] of files) writeFileSync(path, text);
  console.log(
    `${id}: app.js ${Math.round(js.length / 1024)} KB, app.css ${Math.round(css.length / 1024)} KB.`,
  );
}
