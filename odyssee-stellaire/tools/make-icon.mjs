// Build a Windows .ico from a square PNG/JPG source.
// The ICO holds a 256 px PNG payload, which Windows Vista and later accept.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const src = process.argv[2] || 'tools/icon-source.jpg';
const out = process.argv[3] || 'icon.ico';

const png = await sharp(src)
  .resize(256, 256, { fit: 'cover' })
  .png()
  .toBuffer();

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(1, 4); // image count

const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0); // width 256
entry.writeUInt8(0, 1); // height 256
entry.writeUInt8(0, 2); // palette
entry.writeUInt8(0, 3); // reserved
entry.writeUInt16LE(1, 4); // planes
entry.writeUInt16LE(32, 6); // bpp
entry.writeUInt32LE(png.length, 8);
entry.writeUInt32LE(22, 12); // data offset

await fs.writeFile(out, Buffer.concat([header, entry, png]));
console.log(`icon written: ${path.resolve(out)} (${png.length} bytes png)`);
