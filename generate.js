// Runs on every Vercel deploy: lists your R2 bucket and writes photos.json.
// Bird name = folder name (Indian Peafowl/1.jpg), or parsed from the filename
// when the photo sits at the top level (Indian_Peafowl_01.jpg).
const fs = require('fs');
const { S3Client, ListObjectsV2Command } = require('@aws-sdk/client-s3');

const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
const PREFIX = process.env.R2_PREFIX || ''; // optional, e.g. "birds/"
for (const [k, v] of Object.entries({ R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL })) {
  if (!v) { console.error('Missing environment variable: ' + k); process.exit(1); }
}

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
});

const IMG = /\.(jpe?g|png|webp|gif|avif)$/i;
const title = s => s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
const clean = s => s.replace(/\(\s*\d+\s*\)/g, ' ').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();

async function listKeys() {
  const keys = [];
  let token;
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket: R2_BUCKET, Prefix: PREFIX, ContinuationToken: token }));
    (r.Contents || []).forEach(o => IMG.test(o.Key) && keys.push(o.Key));
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  return keys.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

(async () => {
  const base = R2_PUBLIC_URL.replace(/\/$/, '');
  const birds = new Map();
  for (const key of await listKeys()) {
    const rel = key.slice(PREFIX.length).split('/');
    const name = (rel.length > 1
      ? title(clean(rel[0]))
      : title(clean(rel[0].replace(/\.[^.]+$/, '')).replace(/(\s+(\d+|img|photo|pic|copy))+$/i, '').trim())) || 'Unknown';
    if (!birds.has(name)) birds.set(name, []);
    birds.get(name).push(base + '/' + key.split('/').map(encodeURIComponent).join('/'));
  }
  const out = [...birds].map(([name, photos]) => ({ name, photos })).sort((a, b) => a.name.localeCompare(b.name));
  fs.writeFileSync('photos.json', JSON.stringify(out));
  console.log(`photos.json: ${out.length} birds, ${out.reduce((n, b) => n + b.photos.length, 0)} photos`);
})().catch(e => { console.error(e); process.exit(1); });
