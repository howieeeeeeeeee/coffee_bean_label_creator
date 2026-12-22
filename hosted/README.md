# Cafe 59 Beans on ChatGPT Sites

The Site runs the Traditional Chinese and English editor. Everyone with access can see costs and edit records. Restrict access to trusted users in Sites. The shared workspace is a D1 record with an optimistic revision check. Its initial eight profiles and November 2026 menu are in db/initial.json. No database credentials are included.

The browser generates labels, menus and Herwood L2437 sheets using local fonts, illustrations and jsPDF. The Labels page includes saved PNG history and printing. Each menu change saves automatically. Rapid edits share one pending write at a time. Cleared months remain empty. A quick price edit updates both the profile and the menu in one revision. A4 selections and copy counts last until refresh. Saved margin settings are shared.

To copy saved records into MongoDB, open Data & backup, choose Sync to MongoDB and open the preview on the Mac running the companion app. Alternatively download a JSON file and import it into the companion's sync page. The companion connects to MongoDB and asks before writing. The Site itself never receives MongoDB credentials.

Use npm ci, npm run build and the local D1 migration command from the Sites starter before the first local preview. The production migration runs through Sites. Preserve .openai/hosting.json when updating this project.
