-- 0053_rift_duel.sql (the Rift Duel, decision row 2026-12-29)
--
-- The site's 1v1 mode: one member of a group against another, arranged on the page and played in a normal
-- custom game. What a duel is and what can happen to it is `packages/core/src/duel`; this file only keeps it.
--
--   duels         one row per duel. `state` is the whole of it (core's `Duel`), written back in one piece after
--                 every step. The columns beside it repeat what the database itself has to know: whose it is,
--                 whether it is still open and whether it is for the crown (the three unique indexes below), and
--                 `rev`, the count of writes. The server writes `where rev = <the one it read>`, so of two people
--                 who press at the same moment one lands and the other is decided again on what is true by then.
--   duel_rules    a group's own rules. For now that is `k`, how far one duel moves the two on the ladder. No row
--                 is the default, and a finished duel keeps the k it was played for.
--   group_live    learns the kind `duel`: a duel moved, and nothing of the 5v5 evening did.
--
-- Crown, ladder, titles, rivals and streaks are not here. They are worked out from the list of duels every time
-- (core's `duelSeason`), so there is no second number that could say something else.
--
-- **Service role only: no policy, and every right taken from anon and authenticated.** Until both have locked,
-- `state` holds the champion the other one picked in secret, so nobody may read it past the server, not even
-- through Realtime: the tables are not published. The page gets core's `duelBoard`, which leaves the secret out.
--
-- `duels` keys people by `players.id` like every other table. The document names them by PUUID, which is what core
-- and the page know. A row is written by one function for both (`apps/web/lib/duel/supabaseStore.ts`).
--
-- Expand-safe: two new tables and one more word in a check. The running build never reads the tables and never
-- bumps with the new word; a page that is still open from before drops a row of a kind it does not know
-- (`groupLiveRowSchema`) and hears the next one. The build that comes with this file hides the mode while the
-- tables are not there, so either may go first.
--
-- One explicit transaction. Never edit this file once it has been applied. Add a new migration.

begin;

create table public.duels (
  id          uuid        primary key default gen_random_uuid(),
  group_id    uuid        not null references public.groups (id) on delete cascade,
  rev         integer     not null default 0,
  open        boolean     not null,
  crown       boolean     not null,
  caller_id   uuid        not null references public.players (id) on delete cascade,
  opponent_id uuid        references public.players (id) on delete cascade,
  state       jsonb       not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint duels_rev check (rev >= 0),
  constraint duels_two_people check (caller_id <> opponent_id),
  constraint duels_state check (jsonb_typeof(state) = 'object')
);

comment on table public.duels is
  'The Rift Duel (0053): one 1v1 per row, arranged on the site. state is the whole duel (packages/core/src/duel, Duel); the other columns are what the unique indexes and the compare-and-swap need. Service role only: state holds a champion locked in secret. Not published to supabase_realtime.';
comment on column public.duels.rev is
  'How often the row was written. The server updates where rev is the one it read and adds one, so two presses at the same moment never both count.';
comment on column public.duels.open is
  'Not over yet, as far as anybody has written. A duel the clock has ended (48 hours without an answer) stays open here until somebody''s next press; every reader works out for itself that it is over (core''s settleDuel).';
comment on column public.duels.crown is
  'For the crown: best of three, and one open at a time in a group (duels_one_open_crown_idx).';
comment on column public.duels.caller_id is
  'Who called it: players.id of the document''s a. Deleted with the player.';
comment on column public.duels.opponent_id is
  'Who was called, or who took it: players.id of the document''s b. Null while anybody can take it. Deleted with the player, never set to null: that would open the call to everybody again.';
comment on column public.duels.state is
  'The Duel document of packages/core/src/duel/model.ts, people by PUUID. Read through duelSchema (packages/db/src/schemas/duel.ts), sent to nobody as it is.';

-- One duel for the crown at a time, one between the same two whoever called, and one call to anybody per person.
-- The names are how the server tells which of the three was in the way (23505).
create unique index duels_one_open_crown_idx on public.duels (group_id) where open and crown;
create unique index duels_one_open_pair_idx
  on public.duels (group_id, least(caller_id, opponent_id), greatest(caller_id, opponent_id))
  where open and opponent_id is not null;
create unique index duels_one_open_call_idx on public.duels (group_id, caller_id)
  where open and opponent_id is null;

-- A group's duels in the order they were called: the one read there is, page by page.
create index duels_group_created_at_idx on public.duels (group_id, created_at, id);

create trigger duels_set_updated_at
  before update on public.duels
  for each row execute function public.set_updated_at();

create table public.duel_rules (
  group_id   uuid        primary key references public.groups (id) on delete cascade,
  k          smallint    not null default 32,
  updated_at timestamptz not null default now(),
  constraint duel_rules_k check (k between 8 and 64)
);

comment on table public.duel_rules is
  'The Rift Duel (0053): a group''s own rules for its duels. No row is the default. Service role only.';
comment on column public.duel_rules.k is
  'How far one duel moves the two on the ladder of duels: the K of its Elo, 8 to 64. Set by a host. It counts for results from then on; a finished duel keeps its own in state.';

create trigger duel_rules_set_updated_at
  before update on public.duel_rules
  for each row execute function public.set_updated_at();

alter table public.duels enable row level security;
alter table public.duel_rules enable row level security;

revoke all on public.duels, public.duel_rules from public, anon, authenticated;
grant select, insert, update, delete on public.duels, public.duel_rules to service_role;

alter table public.group_live drop constraint group_live_kind;
alter table public.group_live
  add constraint group_live_kind check (kind in ('lobby', 'split', 'game', 'mode', 'ratings', 'roster', 'duel'));

comment on column public.group_live.kind is
  'The last change''s kind: lobby, split, game, mode, ratings, roster or duel (0053). A hint, not a log.';

commit;
