import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const workspace = sqliteTable('workspace', {
  id: integer('id').primaryKey(),
  revision: integer('revision').notNull(),
  data: text('data').notNull(),
})

export const versions = sqliteTable('workspace_versions', {
  revision: integer('revision').primaryKey(),
  createdAt: integer('created_at').notNull(),
  expiresAt: integer('expires_at').notNull(),
  beans: integer('beans').notNull(),
  menus: integer('menus').notNull(),
  labels: integer('labels').notNull(),
  data: text('data').notNull(),
}, table => [index('versions_expiry').on(table.expiresAt)])
