/**
 * `32 games · 23W 9L` with the numbers in mono and the words and letters in the text face
 * (05-design 4: number → mono, word → text). The text reads exactly like `gamesLabel` +
 * `winLossLabel`, so a screen reader and a test see the same string.
 *
 * `joiner="comma"` (M24, docs/05-design.md 16.4): `32 games, 23W 9L`, for a line that already has a
 * middle dot of its own (the board row's settling chip).
 */
export function RecordLine({
  games,
  wins,
  losses,
  order = 'games-first',
  joiner = 'dot',
}: {
  games: number;
  wins: number;
  losses: number;
  order?: 'games-first' | 'record-first';
  joiner?: 'dot' | 'comma';
}) {
  const count = (
    <>
      <span className="num">{games}</span>
      {games === 1 ? ' game' : ' games'}
    </>
  );
  const record = (
    <>
      <span className="num">{wins}</span>W <span className="num">{losses}</span>L
    </>
  );
  const between = joiner === 'comma' ? ', ' : ' · ';
  return order === 'games-first' ? (
    <span>
      {count}
      {between}
      {record}
    </span>
  ) : (
    <span>
      {record}
      {between}
      {count}
    </span>
  );
}
