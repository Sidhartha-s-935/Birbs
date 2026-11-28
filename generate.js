// Scans ./photos and writes photos.json. Runs automatically on Vercel at deploy time.
// Bird name = subfolder name (photos/Indian Peafowl/1.jpg), or parsed from the filename
// when the photo sits directly in photos/ (photos/Indian_Peafowl_01.jpg).
const fs = require('fs');
const path = require('path');

const ROOT = 'photos';
const IMG = /\.(jpe?g|png|webp|gif|avif)$/i;
const title = s => s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
const clean = s => s.replace(/\(\s*\d+\s*\)/g, ' ').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : IMG.test(e.name) ? [p] : [];
  });
}

const birds = new Map();
if (fs.existsSync(ROOT)) {
  for (const file of walk(ROOT).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
    const rel = path.relative(ROOT, file).split(path.sep);
    let name;
    if (rel.length > 1) {
      name = title(clean(rel[0]));
    } else {
      name = title(clean(rel[0].replace(/\.[^.]+$/, '')).replace(/(\s+(\d+|img|photo|pic|copy))+$/i, '').trim());
    }
    name = name || 'Unknown';
    if (!birds.has(name)) birds.set(name, []);
    birds.get(name).push(file.split(path.sep).join('/'));
  }
}

const out = [...birds].map(([name, photos]) => ({ name, photos }))
  .sort((a, b) => a.name.localeCompare(b.name));
fs.writeFileSync('photos.json', JSON.stringify(out, null, 1));
console.log(`photos.json: ${out.length} birds, ${out.reduce((n, b) => n + b.photos.length, 0)} photos`);
