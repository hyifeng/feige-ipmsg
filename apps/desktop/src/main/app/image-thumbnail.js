'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { nativeImage } = require('electron');
const { IMAGE_EXTENSIONS, IMAGE_MIME, MAX_IMAGE_BYTES } = require('./config');

const DEFAULT_MAX_SIZE = 420;
const MAX_DATA_URL_CHARS = 60000;

async function createImageThumbnail(filePath, options = {}) {
  const target = String(filePath || '');
  if (!target) return '';
  const extension = path.extname(target).slice(1).toLowerCase();
  if (!IMAGE_EXTENSIONS.has(extension)) return '';
  const stat = await fs.promises.stat(target).catch(() => null);
  if (!stat || !stat.isFile() || !stat.size || stat.size > MAX_IMAGE_BYTES) return '';
  let image;
  try {
    image = nativeImage.createFromPath(target);
  } catch {
    image = null;
  }
  if (!image || image.isEmpty()) {
    try {
      const raw = await fs.promises.readFile(target);
      const mime = IMAGE_MIME[extension] || `image/${extension}`;
      const dataUrl = `data:${mime};base64,${raw.toString('base64')}`;
      if (dataUrl.length <= MAX_DATA_URL_CHARS) return dataUrl;
    } catch {
      /* fall through */
    }
    return '';
  }
  const size = image.getSize();
  if (!size || !size.width || !size.height) return '';
  const maxSize = Math.max(64, Math.min(1024, Number(options.maxSize) || DEFAULT_MAX_SIZE));
  const limits = [
    maxSize,
    Math.max(64, Math.round(maxSize * 0.75)),
    Math.max(64, Math.round(maxSize * 0.55)),
    Math.max(64, Math.round(maxSize * 0.4)),
  ];
  for (const limit of limits) {
    try {
      const scale = Math.min(1, limit / Math.max(size.width, size.height));
      const resized = scale < 1
        ? image.resize({
            width: Math.max(1, Math.round(size.width * scale)),
            height: Math.max(1, Math.round(size.height * scale)),
            quality: 'good',
          })
        : image;
      const jpeg = resized.toJPEG(72);
      if (jpeg && jpeg.length) {
        const dataUrl = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
        if (dataUrl.length <= MAX_DATA_URL_CHARS) return dataUrl;
      }
    } catch {
      /* try a smaller size */
    }
  }
  return '';
}

module.exports = { createImageThumbnail };
