# Cafe 59 Beans on ChatGPT Sites

The Site runs the Traditional Chinese and English editor. Everyone with access can see costs and edit records. Restrict access to trusted users in Sites. The shared workspace is a D1 record with an optimistic revision check. Its initial eight profiles and November 2026 menu are in db/initial.json. No database credentials are included.

The browser generates labels, menus and 鶴屋 L2437 sheets using local fonts, illustrations and jsPDF. Labels are generated on demand. Previewing, downloading or sharing a PNG or PDF never saves a label or creates a version. Older records remain compatible with backups. Each menu change saves automatically. Rapid edits share one pending write at a time. Cleared months remain empty. A quick price edit updates both the profile and the menu in one revision. A4 selections and copy counts last until refresh. Only Save margins updates the shared sheet settings.

In the library, the pencil opens a bean editor, the tag opens a label preview, and tapping a price edits prices and flavor. Share a sticker PNG or a 鶴屋 L2437 sheet PDF using Share, then choose Mail on iPhone. If sharing is unavailable, download the file to attach it manually.

Open Data & backup → Version history to review, download or restore a previous state. Each successful workspace write saves its pre-edit state when no snapshot exists in the previous ten minutes. Snapshots expire after two calendar months. The indexed cleanup and revision-checked update run in one D1 batch. Restoring affects all editors, downloads a JSON backup of the current state first and leaves other history intact. Anyone who can access this site can also access its retained history.

To copy saved records into MongoDB, open Data & backup, choose Sync to MongoDB and open the preview on the Mac running the companion app. Alternatively download a JSON file and import it into the companion's sync page. The companion connects to MongoDB and asks before writing. The Site itself never receives MongoDB credentials.

Use npm ci, npm run build and the local D1 migration command from the Sites starter before the first local preview. The production migration runs through Sites. Preserve .openai/hosting.json when updating this project.

Run `node --experimental-strip-types --test tests/history.test.mjs` with Node 22.17 or later for the SQLite migration, restore, expiry and rollback tests.

The editor scripts and stylesheet in `editor/` are bundled with the page. Keep them in the build graph so each changed asset gets a new URL. A cached stylesheet from an earlier release can otherwise break the mobile grid. With Playwright and its WebKit browser installed, run `node tests/iphone.cjs` against the local dev server. Pass a preview URL as the first argument to check a production build. This test uses fixture data and blocks legacy asset URLs.

Under Feed direction and margins, download a test sheet and print it on plain A4 at 100%. The reference line should measure 100 mm. The 55 cells use 39.3 mm horizontal and 25.4 mm vertical pitch. The standard top margin is 10.3 mm. Centered and reversed presets use 9.6 and 8.9 mm respectively. Each preset keeps the 1.6 mm row gap.
