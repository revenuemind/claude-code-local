/** Dev-only: pick the Lucide (ISC) icons that scenes may use into rm/assets/icons.json. Usage: node scripts/rm/build-icons.mjs <lucide-static dir> */
import fs from 'node:fs';
const dir = process.argv[2];
const names = `alarm-clock archive arrow-right award badge-check ban banknote bell bell-ring bot brain briefcase bug building building-2 calculator calendar calendar-check camera chart-column chart-line check circle-alert circle-check circle-dollar-sign circle-help circle-x clapperboard clipboard-check clipboard-list clock cloud code coffee coins cpu credit-card crown database door-open download eye factory file-text files filter fingerprint-pattern flag flame folder folder-open gauge gem gift globe graduation-cap hammer hand-coins handshake headphones heart hourglass house image inbox key laptop layers lightbulb link list-checks lock lock-open magnet mail map-pin megaphone message-circle message-square mic monitor moon mouse-pointer-click music network newspaper package party-popper pen-tool percent phone phone-call phone-incoming phone-missed phone-off play plug puzzle receipt recycle refresh-cw repeat rocket route scale scissors search send server settings share-2 shield shield-alert shield-check shopping-bag shopping-cart smartphone smile sparkles star stethoscope store sun target terminal thumbs-up ticket timer trending-down trending-up triangle-alert trophy truck user user-check user-plus users video wallet wand-sparkles wifi wrench x zap`.split(/\s+/);
const out = {};
for (const n of names) {
  const f = `${dir}/icons/${n}.svg`;
  if (!fs.existsSync(f)) { console.warn('missing', n); continue; }
  const s = fs.readFileSync(f, 'utf8');
  out[n] = s.slice(s.indexOf('>', s.indexOf('<svg')) + 1, s.lastIndexOf('</svg>')).replace(/\s+/g, ' ').trim();
}
fs.writeFileSync(new URL('../../rm/assets/icons.json', import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, 'icons');
