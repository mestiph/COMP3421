// Multer configuration for multipart/form-data recipe forms.
// Files are held in memory (bounded by the size limit) and handed to Sharp,
// which writes the optimised WebP versions to /uploads.
const multer = require('multer');
const config = require('../config');
const { badRequest } = require('../lib/errors');

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.maxUploadMb * 1024 * 1024,
    files: 1,
    fields: 20,
    fieldSize: 20 * 1024,
  },
  fileFilter(req, file, cb) {
    if (!ALLOWED.has(file.mimetype)) {
      return cb(badRequest('Only JPEG, PNG or WebP photos are allowed.', {
        image: 'Only JPEG, PNG or WebP photos are allowed.',
      }));
    }
    cb(null, true);
  },
});

// Wraps multer so its errors become our standard 400 JSON shape.
function recipeImage(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? `Photo is too large. The limit is ${config.maxUploadMb} MB.`
        : err.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Only one photo field named "image" is accepted.'
          : 'The upload could not be processed.';
      return next(badRequest(message, { image: message }));
    }
    next(err);
  });
}

module.exports = { recipeImage };
