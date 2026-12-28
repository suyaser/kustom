/** What this browser keeps: one name, tapped once. Nothing else, and nothing leaves the browser. */
const KEY = 'kustom-me',
  box = globalThis as { __ME?: string | null };
export const saved = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return box.__ME ?? null;
  }
};
export function save(id: string | null): void {
  box.__ME = id;
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    /* no storage: it lasts as long as the page */
  }
}
export { KEY as SAVED_KEY };
