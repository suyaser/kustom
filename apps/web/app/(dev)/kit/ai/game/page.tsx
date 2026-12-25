import type { RoleValue } from '@customs/db';
import { notFound } from 'next/navigation';
import { PageGroupProvider } from '@/app/_shell/PageGroup';
import { AiRecap } from '@/components/ai/AiRecap';
import { FIXTURE_NAMES, RATINGS_KNOWN } from '@/components/receipt/fixtures';
import { Shell } from '@/components/shell/Shell';
import type { DetailSeat, DetailTeam, GameDetailView } from '@/lib/games/detail';
import { ORIGINAL_GROUP } from '@/lib/groups/pageGroup';
import { gameDetailFixture } from '@/lib/testing/gameDetailFixture';
import { GameDetail } from '../../../../_games/GameDetail';
import { VoidGame } from '../../../../_games/VoidGame';

/**
 * Dev-only (M16.4, M24): the game page on the stage, for the screenshots the local data cannot reach.
 * `?viewer=lead` draws the admin's `Hide` and `Void game` (the real page decides them from the session);
 * `?recap=none` is the page with no line; `?me=blue|red` seats the viewer on that side's mid;
 * `?state=remake|aram|void|early|old|short|unrated|even` are the games that do not read like the plain
 * one. A 404 in production.
 */
const KIT_RECAP = {
  kind: 'line' as const,
  lineId: '10000000-0000-4000-8000-000000000001',
  text: 'Ayasofya-Kebab-Enjoyer went 9 and 0 on Lee Sin, and Red closed it out in 31 minutes with 31 kills.',
};

const ROLES: readonly RoleValue[] = ['top', 'jungle', 'mid', 'adc', 'support'];
const PUUIDS = Object.keys(FIXTURE_NAMES);

/** Champion, kills, deaths, assists, in the fixture's seat order (Blue top to support, then Red). */
const LINES: readonly (readonly [string, number, number, number])[] = [
  ['Urgot', 6, 9, 7],
  ['Nocturne', 8, 12, 9],
  ['Syndra', 9, 8, 9],
  ['Caitlyn', 8, 11, 7],
  ['Swain', 4, 15, 10],
  ['Ornn', 12, 4, 14],
  ['Elise', 18, 10, 16],
  ['Ekko', 5, 8, 10],
  ['Jhin', 15, 5, 13],
  ['Hwei', 5, 8, 16],
];

function seat(index: number, over: Partial<DetailSeat> = {}): DetailSeat {
  const puuid = PUUIDS[index] ?? `p-${index}`;
  const [champion, kills, deaths, assists] = LINES[index] ?? ['Ahri', 5, 3, 7];
  const red = index >= 5;
  return {
    puuid,
    name: FIXTURE_NAMES[puuid] ?? null,
    role: ROLES[index % 5] ?? null,
    champion,
    kills,
    deaths,
    assists,
    kda: `${kills}/${deaths}/${assists}`,
    kp: 60,
    gold: 11_200,
    damageToChamps: 18_400,
    cs: 182,
    vision: 24,
    goldLabel: '11.2k',
    damageLabel: '18.4k',
    csLabel: '182 CS',
    damageShare: 70,
    award: index === 5 ? 'mvp' : index === 2 ? 'ace' : null,
    delta: red ? 8 + (index % 2) : -(8 + (index % 2)),
    isViewer: false,
    ...over,
  };
}

function team(side: 100 | 200, seats: DetailSeat[]): DetailTeam {
  return { side, won: side === 200, kills: seats.reduce((sum, one) => sum + one.kills, 0), seats };
}

function kitGame(state: string | undefined, me: string | undefined): GameDetailView {
  const mine = me === 'blue' ? 2 : me === 'red' ? 7 : -1;
  let seats = Array.from({ length: 10 }, (_, index) => seat(index, { isViewer: index === mine }));
  let view: Partial<GameDetailView> = {};

  if (state === 'remake') {
    seats = seats.map((one, index) => ({
      ...one,
      kills: 0,
      deaths: index === 3 ? 1 : 0,
      assists: 0,
      kda: index === 3 ? '0/1/0' : '0/0/0',
      award: null,
      delta: null,
    }));
    seats[6] = { ...(seats[6] as DetailSeat), kills: 1, kda: '1/0/0' };
    view = { remake: true, rated: false, ratedStamp: false, durationLabel: '4 min' };
  } else if (state === 'aram') {
    seats = seats.map((one) => ({ ...one, role: null, award: null, delta: null }));
    view = { aram: true, rated: false, receipt: { kind: 'none' }, durationLabel: '19 min' };
  } else if (state === 'void' || state === 'early') {
    seats = seats.map((one) => ({ ...one, award: null, delta: null }));
    view = {
      voidReason: state === 'void' ? 'admin' : 'early-end',
      rated: false,
      ratedStamp: false,
      ...(state === 'early' ? { durationLabel: '12 min' } : {}),
    };
  } else if (state === 'old') {
    // A backfilled game: nobody rolled it, some lanes were never stored, one champion neither.
    seats = seats.map((one, index) => ({
      ...one,
      role: index % 5 === 1 || index % 5 === 3 || index === 4 ? null : one.role,
      champion: index === 6 ? null : one.champion,
      vision: null,
      award: null,
    }));
    view = {
      receipt: {
        kind: 'pre-game',
        reason: 'no-split',
        ratingsBefore: RATINGS_KNOWN,
        rolled: null,
        kickoffBlueWinProb: null,
      },
    };
  } else if (state === 'short') {
    // A nine-player custom: Blue played without a support.
    seats = seats.map((one) => ({ ...one, award: null, delta: null }));
    view = { rated: false, ratedStamp: false, receipt: { kind: 'none' } };
  } else if (state === 'unrated') {
    seats = seats.map((one) => ({ ...one, award: null, delta: null }));
    view = { rated: false, ratedStamp: false, receipt: { kind: 'none' } };
  } else if (state === 'even') {
    view = {
      receipt: {
        kind: 'pre-game',
        reason: 'teams-changed',
        ratingsBefore: RATINGS_KNOWN,
        rolled: null,
        kickoffBlueWinProb: 0.5,
      },
    };
  }

  const blue = seats.slice(0, state === 'short' ? 4 : 5);
  const red = seats.slice(5, 10);
  return gameDetailFixture({ blue: team(100, blue), red: team(200, red), ...view });
}

export default async function KitAiGamePage({
  searchParams,
}: {
  searchParams: Promise<{ viewer?: string; recap?: string; state?: string; me?: string }>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { viewer, recap, state, me } = await searchParams;
  const admin = viewer === 'lead';
  const group = ORIGINAL_GROUP;
  const game = kitGame(state, me);
  return (
    <PageGroupProvider group={group}>
      <Shell group={group} isAdmin={admin} account={admin || me !== undefined ? 'signed-in' : 'anonymous'}>
        <GameDetail
          game={game}
          backHref={`/g/${group.slug}/games`}
          howHref="/how"
          group={group}
          admin={
            admin && !game.remake && !game.aram ? (
              <VoidGame
                groupId={group.id}
                gameId={game.gameId}
                voidReason={game.voidReason}
                redirectTo="/kit/ai/game"
              />
            ) : null
          }
          recap={
            recap === 'none' ? null : (
              <AiRecap recap={KIT_RECAP} groupId={group.id} canHide={admin} hideRedirect="/kit/ai/game" />
            )
          }
        />
      </Shell>
    </PageGroupProvider>
  );
}
