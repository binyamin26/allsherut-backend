/**
 * One-off: retire the "ניקוי מזגן" (AC cleaning) option from the cleaning category.
 * It now lives only under air_conditioning. Removes the value from
 * service_providers.service_details.cleaningTypes (service_type = 'cleaning').
 *
 * USAGE (run inside the Fly container so it uses the app's prod DB config):
 *   node scripts/remove-cleaning-ac-type.js          # dry run, lists affected providers
 *   node scripts/remove-cleaning-ac-type.js --yes    # apply
 */
let db;
try { db = require('/app/config/database'); } catch (e) { db = require('../config/database'); }
const { query } = db;

const VALUE = 'ניקוי מזגן';
const APPLY = process.argv.includes('--yes');

const parse = (v) => {
  if (!v) return {};
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch (e) { return {}; }
};

(async () => {
  const rows = await query("SELECT id, user_id, service_details FROM service_providers WHERE service_type = 'cleaning'");
  const hits = rows.filter((r) => Array.isArray(parse(r.service_details).cleaningTypes) && parse(r.service_details).cleaningTypes.includes(VALUE));
  console.log(`${hits.length} cleaning provider(s) with "${VALUE}":`, hits.map((r) => `#${r.id}`).join(', ') || '-');

  for (const r of hits) {
    const d = parse(r.service_details);
    d.cleaningTypes = d.cleaningTypes.filter((t) => t !== VALUE);
    console.log(`  #${r.id}: ${d.cleaningTypes.length} other type(s) remain`);
    if (d.cleaningTypes.length === 0) console.log(`  ! #${r.id} would be left with no cleaning type`);
    if (APPLY) await query('UPDATE service_providers SET service_details = ? WHERE id = ?', [JSON.stringify(d), r.id]);
  }
  console.log(APPLY ? 'Applied.' : 'Dry run only. Re-run with --yes to apply.');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
