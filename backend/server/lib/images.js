// Server-side image optimisation with Sharp.
// Raw smartphone photos (often 3–8 MB, 4000px+, rotated via EXIF) are:
//   1. decoded — which also proves the bytes really are an image,
//   2. auto-rotated using the EXIF orientation, then metadata (incl. GPS) is dropped,
//   3. saved as WebP at max 1600px (detail view) and 640px (gallery card).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const config = require('../config');
const { badRequest } = require('./errors');

const FULL_WIDTH = 1600;
const THUMB_WIDTH = 640;

fs.mkdirSync(config.uploadDir, { recursive: true });

async function processUpload(buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { failOn: 'error' }).metadata();
  } catch {
    throw badRequest('The photo could not be read. Use a JPEG, PNG or WebP image.', {
      image: 'The photo could not be read. Use a JPEG, PNG or WebP image.',
    });
  }
  if (!['jpeg', 'png', 'webp'].includes(meta.format)) {
    throw badRequest('Only JPEG, PNG or WebP photos are allowed.', {
      image: 'Only JPEG, PNG or WebP photos are allowed.',
    });
  }

  const id = crypto.randomBytes(12).toString('hex');
  const fullName = `${id}.webp`;
  const thumbName = `${id}-thumb.webp`;
  const base = sharp(buffer, { failOn: 'error' }).rotate(); // apply EXIF orientation

  await Promise.all([
    base.clone()
      .resize({ width: FULL_WIDTH, height: FULL_WIDTH, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(path.join(config.uploadDir, fullName)),
    base.clone()
      .resize({ width: THUMB_WIDTH, height: Math.round(THUMB_WIDTH * 0.75), fit: 'cover', position: 'attention' })
      .webp({ quality: 72 })
      .toFile(path.join(config.uploadDir, thumbName)),
  ]);

  return { imageUrl: `/uploads/${fullName}`, thumbUrl: `/uploads/${thumbName}` };
}

// Deletes files previously produced by processUpload. Only touches names that
// match our generated pattern, so a tampered DB value can't delete other files.
function removeFiles(...urls) {
  for (const url of urls) {
    if (!url) continue;
    const name = path.basename(url);
    if (!/^[a-f0-9]{24}(-thumb)?\.webp$/.test(name)) continue;
    fs.rm(path.join(config.uploadDir, name), { force: true }, () => {});
  }
}

module.exports = { processUpload, removeFiles };
