// Server-side image optimisation with Sharp.
// Raw smartphone photos (often 3–8 MB, 4000px+, rotated via EXIF) are:
//   1. checked — the bytes must decode as JPEG, PNG or WebP (the file name and
//      the type the browser claims are not trusted), and be at most 50 megapixels,
//      so a tiny file that unpacks into a gigantic image can't exhaust memory,
//   2. auto-rotated using the EXIF orientation, then metadata (incl. GPS) is dropped,
//   3. saved as new WebP files at max 1600px (detail view) and 640px (gallery card)
//      under random names. The uploaded bytes themselves are never stored or served.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const config = require('../config');
const { badRequest } = require('./errors');

const FULL_WIDTH = 1600;
const THUMB_WIDTH = 640;
const MAX_PIXELS = 50_000_000; // a 50-megapixel phone photo (8160 x 6120) still fits
const UNREADABLE = 'The photo could not be read. Use a JPEG, PNG or WebP image.';

fs.mkdirSync(config.uploadDir, { recursive: true });

async function processUpload(buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { failOn: 'error', limitInputPixels: false }).metadata(); // reads the header only
  } catch {
    throw badRequest(UNREADABLE, { image: UNREADABLE });
  }
  if (!['jpeg', 'png', 'webp'].includes(meta.format)) {
    throw badRequest('Only JPEG, PNG or WebP photos are allowed.', {
      image: 'Only JPEG, PNG or WebP photos are allowed.',
    });
  }
  if (!meta.width || !meta.height || meta.width * meta.height > MAX_PIXELS) {
    const message = 'That photo is too large in pixels (over 50 megapixels). Resize it and try again.';
    throw badRequest(message, { image: message });
  }

  const id = crypto.randomBytes(12).toString('hex');
  const fullName = `${id}.webp`;
  const thumbName = `${id}-thumb.webp`;
  const base = sharp(buffer, { failOn: 'error', limitInputPixels: MAX_PIXELS }).rotate(); // apply EXIF orientation

  const writes = await Promise.allSettled([
    base.clone()
      .resize({ width: FULL_WIDTH, height: FULL_WIDTH, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(path.join(config.uploadDir, fullName)),
    base.clone()
      .resize({ width: THUMB_WIDTH, height: Math.round(THUMB_WIDTH * 0.75), fit: 'cover', position: 'attention' })
      .webp({ quality: 72 })
      .toFile(path.join(config.uploadDir, thumbName)),
  ]);
  if (writes.some(({ status }) => status === 'rejected')) {
    // Wait for both writers before cleaning up partially saved photos.
    removeFiles(fullName, thumbName);
    throw badRequest(UNREADABLE, { image: UNREADABLE });
  }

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
