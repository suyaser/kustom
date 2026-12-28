import type { ServiceClient } from '../supabase';

/**
 * A few tables in memory behind the part of supabase-js the same-accounts code uses (`lib/people/`), so its
 * steps can be tested without the local stack. Tests only.
 *
 * It keeps `game_players`' primary key, because "never a second row for one seat" is the point of half of those
 * tests. A filter on an embedded column (`games.started_at`) follows the row's `game_id`; a `games` row brings
 * its `game_facts` along. `calls` lists every request as `table verb`, and `fail` makes one of them answer an
 * error.
 */
export type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;

const PRIMARY_KEYS: Record<string, readonly string[]> = {
  game_players: ['game_id', 'player_id'],
  group_memberships: ['group_id', 'player_id'],
  ratings: ['group_id', 'player_id'],
};

export function memoryDb(tables: Tables) {
  const calls: string[] = [];
  const failing: { call: string; skip: number; times: number }[] = [];

  const rowsOf = (table: string): Row[] => {
    tables[table] ??= [];
    return tables[table];
  };
  const keyOf = (table: string, row: Row) =>
    (PRIMARY_KEYS[table] ?? ['id']).map((column) => row[column]).join();
  const cellOf = (row: Row, column: string): unknown => {
    const [embedded, inner] = column.split('.');
    if (inner === undefined) return row[column];
    return rowsOf(embedded as string).find((other) => other.id === row.game_id)?.[inner];
  };

  class Query implements PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }> {
    private readonly filters: ((row: Row) => boolean)[] = [];
    private verb = 'select';
    private values: Row = {};
    private single = false;
    private window: [number, number] = [0, Number.POSITIVE_INFINITY];

    constructor(private readonly table: string) {}

    private where(test: (row: Row) => boolean): this {
      this.filters.push(test);
      return this;
    }
    select(): this {
      return this;
    }
    order(): this {
      return this;
    }
    update(values: Row): this {
      this.verb = 'update';
      this.values = values;
      return this;
    }
    delete(): this {
      this.verb = 'delete';
      return this;
    }
    upsert(rows: Row | Row[]): this {
      this.verb = 'upsert';
      this.values = { rows: Array.isArray(rows) ? rows : [rows] };
      return this;
    }
    eq(column: string, value: unknown): this {
      return this.where((row) => cellOf(row, column) === value);
    }
    in(column: string, values: readonly unknown[]): this {
      return this.where((row) => values.includes(cellOf(row, column)));
    }
    not(column: string, _is: 'is', value: null): this {
      return this.where((row) => (cellOf(row, column) ?? null) !== value);
    }
    gt(column: string, value: string): this {
      return this.where((row) => String(cellOf(row, column)) > value);
    }
    gte(column: string, value: string): this {
      return this.where((row) => String(cellOf(row, column)) >= value);
    }
    range(from: number, to: number): this {
      this.window = [from, to + 1];
      return this;
    }
    limit(count: number): this {
      this.window = [0, count];
      return this;
    }
    maybeSingle(): this {
      this.single = true;
      return this;
    }

    private run() {
      const call = `${this.table} ${this.verb}`;
      calls.push(call);
      const broken = failing.find((one) => one.call === call && one.times > 0);
      if (broken !== undefined && broken.skip > 0) {
        broken.skip -= 1;
      } else if (broken !== undefined) {
        broken.times -= 1;
        return { data: null, error: { message: 'the test broke this call' } };
      }

      const rows = rowsOf(this.table);
      if (this.verb === 'upsert') {
        // Every upsert in this code ignores a row that is already there.
        const known = new Set(rows.map((row) => keyOf(this.table, row)));
        const added = (this.values.rows as Row[]).filter((row) => !known.has(keyOf(this.table, row)));
        rows.push(...added.map((row) => ({ ...row })));
        return { data: added, error: null };
      }
      const hit = rows.filter((row) => this.filters.every((test) => test(row)));
      if (this.verb === 'delete') {
        tables[this.table] = rows.filter((row) => !hit.includes(row));
        return { data: hit, error: null };
      }
      if (this.verb === 'update') {
        const after = rows.map((row) => (hit.includes(row) ? { ...row, ...this.values } : row));
        if (new Set(after.map((row) => keyOf(this.table, row))).size !== after.length) {
          return { data: null, error: { code: '23505', message: `duplicate key in ${this.table}` } };
        }
        tables[this.table] = after;
        return { data: after.filter((_, index) => hit.includes(rows[index] as Row)), error: null };
      }
      const page = hit
        .slice(...this.window)
        .map((row) =>
          this.table === 'games'
            ? { ...row, game_facts: rowsOf('game_facts').filter((facts) => facts.game_id === row.id) }
            : { ...row },
        );
      return { data: this.single ? (page[0] ?? null) : page, error: null };
    }

    // biome-ignore lint/suspicious/noThenProperty: a supabase-js query is awaited as it is, so this one is too.
    then<A, B>(
      onDone?: ((value: { data: unknown; error: { message: string } | null }) => A | PromiseLike<A>) | null,
      onError?: ((reason: unknown) => B | PromiseLike<B>) | null,
    ): Promise<A | B> {
      return Promise.resolve()
        .then(() => this.run())
        .then(onDone, onError);
    }
  }

  return {
    client: { from: (table: string) => new Query(table) } as unknown as ServiceClient,
    tables,
    calls,
    /** After `skip` good ones, the next `times` requests `table verb` answer an error and change nothing. */
    fail: (call: string, { skip = 0, times = 1 } = {}) => {
      failing.push({ call, skip, times });
    },
  };
}
