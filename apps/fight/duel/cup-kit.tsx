// The cup of a tournament: a trophy cut out of the same gold paper as the crown (kit.tsx), with two handles, a black foot and
// a band around its belly that carries the number of the tournament. Painted once, so it can be thrown, turned and lifted.
import type { CSSProperties } from 'react';
import { useType } from '../pages/fighters-kit';
import { setLine } from '../pages/tonight-press';
import { cx, rnd } from '../ui/kit';
import { Bake, dots, type G, paper, specks, trace } from '../ui/paint';
import './cup-kit.css';

type Pt = [number, number];
const INK = '#0d0b0c',
  PAPER = '#fffdf6',
  GOLD = '#ffc629';
/** The colour of the band. */
export type CupTone = 'red' | 'blue' | 'ink';
const BAND: Record<CupTone, string> = { red: '#e4002e', blue: '#1673ff', ink: INK };

/* In units of its width, from handle to handle. The middle of its lower edge is 0, 0. */
/** How high it is. */
export const CUP_TALL = 1.17;
/** Its right side, from the lip down to where the foot begins. The left one is the same, cut by the same unsteady hand. */
const SIDE: Pt[] = [
  [0.17, -1.17],
  [0.322, -1.14],
  [0.334, -1.062],
  [0.294, -1.048],
  [0.292, -0.9],
  [0.272, -0.77],
  [0.222, -0.65],
  [0.145, -0.56],
  [0.062, -0.505],
  [0.05, -0.452],
  [0.108, -0.43],
  [0.108, -0.374],
  [0.052, -0.352],
  [0.06, -0.292],
  [0.112, -0.236],
  [0.2, -0.2],
  [0.212, -0.142],
];
const FOOT: Pt[] = [
  [0.266, -0.15],
  [0.3, 0],
];
/** The middle of the right handle, and how thick both are. */
const HANDLE: Pt[] = [
  [0.25, -1.0],
  [0.395, -1.012],
  [0.457, -0.945],
  [0.452, -0.815],
  [0.398, -0.7],
  [0.3, -0.628],
  [0.17, -0.61],
];
const THICK = 0.078;
/** Both sides of it as one outline, each cut a little off the line. */
const whole = (half: Pt[], seed: number): Pt[] => {
  const r = rnd(seed),
    off = (): number => (r() - 0.5) * 0.011;
  return [
    ...half.map(([u, v]): Pt => [u + off(), v + off()]),
    ...half.map(([u, v]): Pt => [-u + off(), v + off()]).reverse(),
  ];
};
const BODY = whole(SIDE, 12),
  BASE = whole(FOOT, 5),
  EARS = [HANDLE, HANDLE.map(([u, v]): Pt => [-u - 0.004, v + 0.008])];

/** `x`, `y`: where the middle of its foot stands. `w` from handle to handle, `tilt` in degrees. `no` stands on the band. */
export function paintCup(
  g: G,
  x: number,
  y: number,
  w: number,
  tilt = 5,
  shadow = true,
  { no, tone = 'red' }: { no?: number | undefined; tone?: CupTone | undefined } = {},
): void {
  const d = g.getTransform().a || 1,
    at = ([u, v]: Pt): Pt => [u * w, v * w],
    shape = (p: Pt[]) => {
      g.beginPath();
      trace(g, p.map(at));
    },
    ear = (p: Pt[], thick: number, color: string | CanvasGradient) => {
      g.beginPath();
      p.map(at).forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.lineWidth = thick * w;
      g.strokeStyle = color;
      g.stroke();
    },
    around = (p: Pt[], by: number, color: string) => {
      shape(p);
      g.lineWidth = by * 2 * w;
      g.strokeStyle = color;
      g.stroke();
      g.fillStyle = color;
      g.fill();
    };
  // the ink edge and the rim of white paper the scissors left; a small one keeps enough of both to be read
  const ink = Math.max(0.017, 1.1 / w),
    rim = ink + Math.max(0.026, 1.5 / w);
  g.save();
  g.translate(x, y);
  g.rotate((tilt * Math.PI) / 180);
  g.lineJoin = 'miter';
  g.miterLimit = 2.4;
  g.lineCap = 'butt';
  if (shadow) {
    // one shadow for all of it: it is laid down first, and the paper covers what of it fell on the cup
    g.save();
    g.shadowColor = 'rgba(20,4,0,.55)';
    g.shadowBlur = w * 0.07 * d;
    g.shadowOffsetX = w * 0.02 * d;
    g.shadowOffsetY = w * 0.04 * d;
    for (const p of EARS) ear(p, THICK + rim * 2, PAPER);
    around(BODY, rim, PAPER);
    around(BASE, rim, PAPER);
    g.restore();
  }
  for (const p of EARS) ear(p, THICK + rim * 2, PAPER);
  around(BODY, rim, PAPER);
  around(BASE, rim, PAPER);

  const metal = g.createLinearGradient(-w * 0.42, -w * 1.1, w * 0.4, -w * 0.1);
  metal.addColorStop(0, '#ffe680');
  metal.addColorStop(0.42, GOLD);
  metal.addColorStop(1, '#ffab17');
  // too small for the finer things a printer does: big plain pieces, so that it is still a cup
  const tiny = w < 34;

  for (const p of EARS) {
    ear(p, THICK + ink * 2, INK);
    ear(p, THICK, metal);
    // the light runs along the inside of the handle
    ear(
      p.map(([u, v]): Pt => [u * 0.955, v + 0.018]),
      THICK * 0.24,
      'rgba(255,250,214,.75)',
    );
  }
  around(BASE, ink, INK);
  around(BODY, ink, INK);

  g.save();
  shape(BODY);
  g.clip();
  g.fillStyle = metal;
  g.fillRect(-w, -w * 1.3, w * 2, w * 1.4);
  // the folds: every piece of the paper takes the light another way
  const fold = (color: string, p: Pt[]) => {
    g.fillStyle = color;
    shape(p);
    g.fill();
  };
  fold('rgba(224,96,12,.34)', [
    [-0.36, -1.06],
    [-0.236, -1.05],
    [-0.215, -0.8],
    [-0.12, -0.58],
    [-0.05, -0.5],
    [-0.3, -0.5],
  ]);
  fold('rgba(255,252,226,.82)', [
    [-0.205, -1.05],
    [-0.118, -1.04],
    [-0.1, -0.76],
    [-0.046, -0.52],
    [-0.075, -0.52],
    [-0.172, -0.72],
  ]);
  fold('rgba(255,252,226,.5)', [
    [-0.085, -1.04],
    [-0.056, -1.04],
    [-0.046, -0.76],
    [-0.02, -0.52],
    [-0.034, -0.52],
    [-0.068, -0.74],
  ]);
  fold('rgba(224,96,12,.3)', [
    [0.128, -1.04],
    [0.36, -1.06],
    [0.36, -0.5],
    [0.03, -0.5],
    [0.092, -0.7],
  ]);
  fold('rgba(198,66,0,.34)', [
    [0.226, -1.05],
    [0.36, -1.06],
    [0.36, -0.5],
    [0.06, -0.5],
    [0.17, -0.66],
  ]);
  // stem, knot and foot
  fold('rgba(255,252,226,.7)', [
    [-0.05, -0.5],
    [-0.012, -0.5],
    [-0.012, -0.3],
    [-0.06, -0.19],
    [-0.19, -0.14],
    [-0.21, -0.2],
    [-0.05, -0.31],
  ]);
  fold('rgba(214,80,0,.3)', [
    [0.02, -0.5],
    [0.12, -0.5],
    [0.24, -0.14],
    [0.08, -0.14],
    [0.02, -0.3],
  ]);
  if (!tiny) {
    // printer's dots that grow down and to the right, into the shade
    g.save();
    g.rotate(-0.62);
    g.translate(-w * 0.95, -w * 1.3);
    dots(g, 0, 0, w * 1.9, w * 1.9, Math.max(3.2, w / 42), '#e2600c', 0.42, 1.55);
    g.restore();
  }
  // what one sees of the inside, and the lip in front of it
  fold('#8f3a04', [
    [-0.284, -1.133],
    [-0.15, -1.153],
    [0.15, -1.153],
    [0.284, -1.131],
    [0.15, -1.106],
    [-0.15, -1.108],
  ]);
  const fine = Math.max(0.011, 0.8 / w);
  if (!tiny)
    for (const p of [
      [
        [-0.36, -1.062],
        [-0.16, -1.034],
        [0.16, -1.034],
        [0.36, -1.062],
      ],
      [
        [-0.12, -0.428],
        [0.12, -0.428],
      ],
      [
        [-0.12, -0.374],
        [0.12, -0.374],
      ],
    ] satisfies Pt[][])
      ear(p, fine, INK);
  // the band: a strip of paper glued around its belly, so it bends with it
  const top = (o: number): Pt[] => [
      [-0.4, -0.972 + o],
      [-0.2, -0.938 + o],
      [0, -0.926 + o],
      [0.2, -0.938 + o],
      [0.4, -0.972 + o],
    ],
    low = (o: number): Pt[] => [
      [0.4, -0.744 + o],
      [0.2, -0.7 + o],
      [0, -0.686 + o],
      [-0.2, -0.7 + o],
      [-0.4, -0.744 + o],
    ];
  if (!tiny) {
    fold(INK, [...top(-0.026), ...low(0.026)]);
    fold(PAPER, [...top(-0.015), ...low(0.015)]);
  }
  fold(BAND[tone], [...top(0), ...low(0)]);
  // the band goes round into the shade as well
  fold('rgba(13,11,12,.2)', [
    [0.19, -1],
    [0.4, -1],
    [0.4, -0.66],
    [0.13, -0.66],
  ]);
  g.fillStyle = PAPER;
  const has = no !== undefined && w >= 34,
    spots = has ? [-0.215, 0.215] : tiny ? [] : [-0.2, -0.1, 0, 0.1, 0.2];
  if (has) {
    const text = String(no);
    setLine(g, text, -0.155 * w, -0.898 * w, 0.31 * w, 0.182 * w, 0.7);
  }
  for (const u of spots) {
    const v = -0.812 - u * u * 0.8,
      s = has ? 0.03 : u === 0 ? 0.062 : 0.044;
    shape([
      [u, v - s],
      [u + s * 0.8, v],
      [u, v + s],
      [u - s * 0.8, v],
    ]);
    g.fill();
  }
  g.save();
  g.translate(-w, -w * 1.3);
  paper(g, w * 2, w * 1.5, 0.6);
  specks(g, w * 2, w * 1.5, 0.2);
  g.restore();
  g.restore();
  // the light on the upper edge of the foot
  fold('#4a3d3e', [
    [-0.262, -0.146],
    [0.262, -0.146],
    [0.268, -0.118],
    [-0.268, -0.118],
  ]);
  g.restore();
}

/** The cup alone, standing in a box `size` by `size`. `no`: the number on its band. Without a `label` it is only decoration. */
export const CupArt = ({
  size,
  no,
  tone,
  tilt = 5,
  label,
  className,
  style,
}: {
  size: number;
  no?: number | undefined;
  tone?: CupTone | undefined;
  tilt?: number;
  label?: string | undefined;
  className?: string | undefined;
  style?: CSSProperties | undefined;
}) => {
  const type = useType();
  return (
    <span className={cx('ck-cup', className)} style={{ ...style, width: size, height: size }}>
      <Bake
        w={size}
        h={size}
        on={[no, tone, tilt, type]}
        label={label}
        draw={(g) => paintCup(g, size * 0.485, size * 0.892, size * 0.71, tilt, true, { no, tone })}
      />
    </span>
  );
};

const flat = (p: Pt[]): string => p.map((q) => q.join()).join(' ');
const MARK: Pt[] = [
    [21, 6],
    [79, 6],
    [76, 34],
    [68, 50],
    [57, 59],
    [57, 70],
    [74, 79],
    [76, 94],
    [24, 94],
    [26, 79],
    [43, 70],
    [43, 59],
    [32, 50],
    [24, 34],
  ],
  LOOP: Pt[] = [
    [70, 15],
    [92, 15],
    [92, 29],
    [84, 42],
    [66, 48],
  ],
  LOOPS = [LOOP, LOOP.map(([x, y]): Pt => [100 - x, y])].map(flat);
/** The sign of whoever has the cup, for a line of text or a list. */
export function CupMark({
  size,
  label,
  className,
}: {
  size: number;
  label?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <svg
      className={cx('ck-mark', className)}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <g fill="none" strokeLinejoin="miter">
        {LOOPS.map((p) => (
          <polyline key={p} points={p} stroke={INK} strokeWidth={19} />
        ))}
        {LOOPS.map((p) => (
          <polyline key={p} points={p} stroke={GOLD} strokeWidth={8} />
        ))}
      </g>
      <polygon
        points={flat(MARK)}
        fill={GOLD}
        stroke={INK}
        strokeWidth={11}
        style={{ paintOrder: 'stroke' }}
      />
    </svg>
  );
}
