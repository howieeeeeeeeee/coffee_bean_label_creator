const interval = 10 * 60 * 1000

// Keep the UTC time of day. December 31, for example, expires on February's last day.
export function expiry(now: number) {
  const end = new Date(now)
  const day = end.getUTCDate()
  end.setUTCMonth(end.getUTCMonth() + 3, 0)
  return end.setUTCDate(Math.min(day, end.getUTCDate()))
}

export async function saveWorkspace(
  db: D1Database, revision: number, data: string, initial: string, now = Date.now()
) {
  // D1 batches are atomic. Both the snapshot and the update check the same
  // revision so a stale editor can never create a spurious restore point.
  const queries = []
  if (revision === 0) {
    queries.push(db.prepare(
      'INSERT INTO workspace (id, revision, data) VALUES (1, 0, ?) ON CONFLICT(id) DO NOTHING'
    ).bind(initial))
  }
  queries.push(
    db.prepare('DELETE FROM workspace_versions WHERE expires_at <= ?').bind(now),
    db.prepare(`
      INSERT INTO workspace_versions (revision, created_at, expires_at, beans, menus, labels, data)
      SELECT revision, ?, ?, json_array_length(data, '$.beans'), json_array_length(data, '$.menus'),
             json_array_length(data, '$.labels'), data
      FROM workspace
      WHERE id = 1 AND revision = ? AND COALESCE(
        (SELECT created_at FROM workspace_versions ORDER BY revision DESC LIMIT 1), 0
      ) <= ?
    `).bind(now, expiry(now), revision, now - interval),
    db.prepare('UPDATE workspace SET revision = revision + 1, data = ? WHERE id = 1 AND revision = ?')
      .bind(data, revision)
  )
  const results = await db.batch(queries)
  return results[results.length - 1].meta.changes === 1
}
