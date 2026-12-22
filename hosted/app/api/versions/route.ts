import { and, desc, eq, gt, lt } from 'drizzle-orm'
import { getDb } from '@/db'
import { versions } from '@/db/schema'

export const dynamic = 'force-dynamic'
const json = (payload: unknown, status = 200) =>
  Response.json(payload, {status, headers: {'Cache-Control':'private, no-store'}})
const pageSize = 20

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const revision = query.get('revision')
  const before = query.get('before')
  if ((revision !== null && before !== null) ||
      [revision, before].some(v => v !== null && (!/^\d+$/.test(v) || !Number.isSafeInteger(Number(v))))) {
    return json({error:'invalid'}, 400)
  }
  try {
    const db = getDb()
    const active = gt(versions.expiresAt, Date.now())
    if (revision !== null) {
      const [row] = await db.select().from(versions)
        .where(and(active, eq(versions.revision, Number(revision)))).limit(1)
      if (!row) return json({error:'expired'}, 404)
      return json({revision:row.revision, createdAt:row.createdAt, data:JSON.parse(row.data)})
    }
    const {revision: id, createdAt, beans, labels, menus} = versions
    const rows = await db.select({revision:id, createdAt, beans, labels, menus}).from(versions)
      .where(and(active, before === null ? undefined : lt(id, Number(before))))
      .orderBy(desc(id)).limit(pageSize + 1)
    return json({versions:rows.slice(0, pageSize), more:rows.length > pageSize})
  } catch { return json({error:'database'}, 503) }
}
