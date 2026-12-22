import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { expiry, saveWorkspace } from '../db/history.ts'

const initial = readFileSync('db/initial.json','utf8')
const t = Date.parse('2026-12-31T12:30:00.123Z')
const edit = JSON.parse(initial)
edit.beans[0].price = 999
edit.menus[0].items.reverse()
const updated = JSON.stringify(edit)

function fixture() {
  const sql = new DatabaseSync(':memory:')
  for (const file of readdirSync('drizzle').filter(f => f.endsWith('.sql')).sort()) {
    sql.exec(readFileSync('drizzle/'+file, 'utf8'))
  }
  // Exercise the production statements against SQLite, including atomic batch failure.
  const db = {
    prepare: query => ({bind: (...values) => () => ({meta:sql.prepare(query).run(...values)})}),
    batch(queries) {
      sql.exec('BEGIN')
      try {
        const results = queries.map(q => q())
        sql.exec('COMMIT')
        return results
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
  }
  return {
    sql,
    save: (revision, data, now) => saveWorkspace(db, revision, data, initial, now),
    versions: () => sql.prepare('SELECT * FROM workspace_versions ORDER BY revision').all(),
    head: () => sql.prepare('SELECT * FROM workspace').get(),
  }
}

test('captures the previous state, limits writes and rejects stale revisions', async () => {
  const {save, versions, head} = fixture()
  assert.equal(await save(0, updated, t), true)
  const [snapshot] = versions()
  assert.equal(snapshot.data, initial)
  assert.equal(snapshot.beans, 8)
  assert.equal(snapshot.menus, 1)
  assert.equal(snapshot.labels, 0)
  assert.equal(await save(1, updated, t+599999), true)
  assert.equal(await save(0, initial, t+600000), false)
  assert.equal(await save(1, initial, t+600000), false)
  assert.equal(versions().length, 1)
  assert.equal(await save(2, snapshot.data, t+600000), true)
  assert.deepEqual(versions().map(v => v.revision), [0,2])
  assert.equal(versions()[1].data, updated)
  assert.equal(head().data, initial)
  assert.equal(head().revision, 3)
})

test('keeps the full two months and prunes at the UTC expiry', async () => {
  const {save, versions} = fixture()
  assert.equal(expiry(t), Date.parse('2027-02-28T12:30:00.123Z'))
  assert.equal(expiry(Date.UTC(2023,11,31)), Date.UTC(2024,1,29))
  await save(0, updated, t)
  await save(1, updated, expiry(t)-1)
  assert.equal(versions().length, 2)
  await save(2, initial, expiry(t))
  assert.deepEqual(versions().map(v => v.revision), [1])
})

test('an interrupted save rolls back snapshots and live edits together', async () => {
  const {sql, save, head, versions} = fixture()
  sql.exec("CREATE TRIGGER fail BEFORE UPDATE ON workspace BEGIN SELECT RAISE(ABORT, 'interrupted'); END")
  await assert.rejects(save(0, updated, t), /interrupted/)
  assert.equal(head(), undefined)
  assert.equal(versions().length, 0)
})
