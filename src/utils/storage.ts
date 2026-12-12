import type { HistoryItem } from '../types.ts';

const STORAGE_KEY = 'saringdulu_history_v1';
const MAX_HISTORY_ITEMS = 5;

export function loadHistory(): HistoryItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is HistoryItem =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.previewText === 'string' &&
          typeof item.checkedAt === 'string' &&
          Boolean(item.result)
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveHistoryItem(item: HistoryItem): HistoryItem[] {
  const existing = loadHistory();
  const deduped = existing.filter((entry) => entry.previewText !== item.previewText);
  const next = [item, ...deduped].slice(0, MAX_HISTORY_ITEMS);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode restriction errors
  }
  return next;
}

export function clearHistoryStorage(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
