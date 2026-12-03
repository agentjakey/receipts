// Photos for the "through the lens" slide. Put originals in photos-inbox/ (gitignored),
// run `npm run photos`, then list them under `photos:` in content/<year>.yaml with alt text.
// Every output is re-encoded: orientation applied, then all metadata dropped (EXIF, GPS,
// camera, XMP, ICC beyond sRGB), resized to at most 1080 px wide. Originals are untouched.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const IN = 'photos-inbox';
const OUT = 'public/photos';
const EXT = /\.(jpe?g|png|webp|heic|heif|tiff?)$/i;

if (!fs.existsSync(IN)) { console.log(`no ${IN}/ folder; make it and drop photos in`); process.exit(0); }
fs.mkdirSync(OUT, { recursive: true });
const files = fs.readdirSync(IN).filter((f) => EXT.test(f)).sort();
if (!files.length) { console.log(`${IN}/ is empty`); process.exit(0); }

const lines: string[] = [];
for (const f of files) {
  const name = path.parse(f).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'photo';
  const out = path.join(OUT, `${name}.jpg`);
  // .rotate() bakes in the EXIF orientation; sharp writes no metadata unless asked to.
  await sharp(path.join(IN, f)).rotate().resize({ width: 1080, withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
  const meta = await sharp(out).metadata();
  if (meta.exif || meta.xmp || meta.iptc) throw new Error(`${out} still carries metadata`);
  lines.push(`  - { src: photos/${name}.jpg, alt: "Describe the photo for screen readers." }`);
  console.log(`${f} -> ${out} (${meta.width}x${meta.height}, metadata stripped)`);
}
console.log(`\nAdd to content/<year>.yaml under photos: (and write real alt text)\n${lines.join('\n')}`);
