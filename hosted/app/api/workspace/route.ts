import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db'
import { workspace } from '@/db/schema'
import initial from '@/db/initial.json'
import config from '@/app/config.json'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control':'private, no-store' }
const json = (payload:unknown, status=200) => Response.json(payload, {headers,status})
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,50}$/)
const field = (n:number) => z.string().trim().max(n).regex(/^[^\x00-\x1f\x7f]*$/)
const amount = z.number().int().min(0).max(99999).nullable()
const bean = z.object({
  id, origin:z.string().refine(v => Object.hasOwn(config.origins,v)),
  name:field(36).refine(Boolean), english:field(65), roast:field(18), flavor:field(80),
  process:field(25), price:amount, drip:amount, cost:z.number().min(0).max(999999).nullable().default(null),
})
const unique = (rows:{id:string}[]) => new Set(rows.map(row=>row.id)).size===rows.length
const menu = z.object({
  month:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  customOrder:z.boolean().optional(),
  items:z.array(bean.extend({new:z.boolean()})).max(10).refine(unique),
})
const label = z.object({id, bean, date:z.union([z.string().date(),z.literal('')]), saved:field(32)})
const length = z.number().min(0).max(297)
const stock = z.object({type:z.literal('L2437'),left:length,top:length,gapX:length,gapY:length}).refine(s =>
  s.left + 5*36.8 + 4*s.gapX <= 210.00001 && s.top + 11*23.8 + 10*s.gapY <= 297.00001)
const update = z.object({
  revision:z.number().int().nonnegative().safe(),
  data:z.object({
    version:z.literal(1), beans:z.array(bean).max(5000).refine(unique),
    labels:z.array(label).max(5000).refine(unique), stock,
    menus:z.array(menu).max(1200).refine(ms => new Set(ms.map(m=>m.month)).size===ms.length),
  }),
})

export async function GET(request:Request) {
  try {
    const [row] = await getDb().select().from(workspace).where(eq(workspace.id,1)).limit(1)
    const revision = row?.revision ?? 0
    if (new URL(request.url).searchParams.get('revision') === String(revision)) {
      return new Response(null,{status:204,headers})
    }
    return json({revision,data:row ? JSON.parse(row.data) : initial})
  } catch { return json({error:'database'},503) }
}

export async function PUT(request:Request) {
  const source = request.headers.get('origin')
  if (source && source !== new URL(request.url).origin) return json({error:'invalid'},403)
  if (!request.headers.get('content-type')?.startsWith('application/json')) return json({error:'invalid'},415)
  const parsed = update.safeParse(await request.json().catch(()=>null))
  if (!parsed.success) return json({error:'invalid'},400)
  const {revision,data} = parsed.data
  const values = {revision:revision+1, data:JSON.stringify(data)}
  if (new TextEncoder().encode(values.data).length > 1_900_000) return json({error:'size'},413)
  try {
    const db = getDb()
    // One atomic compare-and-swap prevents two sessions overwriting each other.
    const result = revision === 0
      ? await db.insert(workspace).values({id:1,...values}).onConflictDoNothing().run()
      : await db.update(workspace).set(values).where(and(eq(workspace.id,1),eq(workspace.revision,revision))).run()
    if (!result.meta.changes) return json({error:'conflict'},409)
    return json({revision:values.revision,data})
  } catch { return json({error:'database'},503) }
}
