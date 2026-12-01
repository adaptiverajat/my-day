import { createClient } from '@libsql/client/web';

let client = null;

function getClient() {
  if (client) return client;
  const url = import.meta.env.VITE_TURSO_DATABASE_URL;
  const authToken = import.meta.env.VITE_TURSO_AUTH_TOKEN;
  if (!url || !authToken) {
    throw new Error('Missing Turso configuration');
  }
  client = createClient({ url, authToken });
  return client;
}

const CACHE_LECTURES_KEY = 'lectures_mobile_cache_v1';
const CACHE_FILTERS_KEY = 'lectures_mobile_filters_v1';
const CACHE_LAST_PLAYED_KEY = 'lectures_mobile_last_played_v1';

export async function fetchLectures() {
  try {
    const turso = getClient();
    const rs = await turso.execute(
      'SELECT id, lecture_id, title, year, duration, duration_seconds, section_no, section, sub_section, status, completed_date, notes, transcript FROM lectures ORDER BY id ASC'
    );
    const rows = rs.rows.map((r) => ({
      ...r,
      id: Number(r.id),
      duration_seconds: Number(r.duration_seconds || 0)
    }));
    try {
      localStorage.setItem(CACHE_LECTURES_KEY, JSON.stringify(rows));
    } catch {
      // Ignore storage quota errors
    }
    return { rows, offline: false };
  } catch (err) {
    try {
      const cached = localStorage.getItem(CACHE_LECTURES_KEY);
      if (cached) {
        return { rows: JSON.parse(cached), offline: true };
      }
    } catch {
      // Ignore parse error
    }
    throw err;
  }
}

export async function updateLectureStatus(id, nextStatus) {
  const completedDate =
    nextStatus === 'completed' ? new Date().toISOString().split('T')[0] : null;
  const turso = getClient();
  await turso.execute({
    sql: "UPDATE lectures SET status = ?, completed_date = ?, updated_at = datetime('now') WHERE id = ?",
    args: [nextStatus, completedDate, id]
  });
}

export function loadLocalFilters() {
  try {
    const raw = localStorage.getItem(CACHE_FILTERS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveLocalFilters(filters) {
  try {
    localStorage.setItem(CACHE_FILTERS_KEY, JSON.stringify(filters));
  } catch {
    // Ignore
  }
}

export function loadLocalLastPlayed() {
  try {
    const raw = localStorage.getItem(CACHE_LAST_PLAYED_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveLocalLastPlayed(state) {
  try {
    localStorage.setItem(CACHE_LAST_PLAYED_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export async function fetchRemoteState(key) {
  try {
    const turso = getClient();
    const rs = await turso.execute({
      sql: 'SELECT value, updated_at FROM lecture_player_state WHERE key = ?',
      args: [key]
    });
    if (rs.rows.length > 0 && rs.rows[0].value) {
      const rawUpdatedAt = rs.rows[0].updated_at;
      const updatedAt = rawUpdatedAt
        ? Date.parse(String(rawUpdatedAt).replace(' ', 'T') + 'Z') || 0
        : 0;
      return {
        value: JSON.parse(rs.rows[0].value),
        updatedAt
      };
    }
  } catch {
    // Offline fallback
  }
  return null;
}

export async function saveRemoteState(key, value) {
  try {
    const turso = getClient();
    await turso.execute({
      sql: `INSERT INTO lecture_player_state (key, value, updated_at)
            VALUES (?, ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
      args: [key, JSON.stringify(value)]
    });
  } catch {
    // Ignore offline error; localStorage still retains it
  }
}
