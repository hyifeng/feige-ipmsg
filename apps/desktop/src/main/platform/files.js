'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

async function exists(target) {
  await fsp.access(target);
  return true;
}

function entryFlags(entry) {
  return {
    name: entry.name,
    isFile: entry.isFile(),
    isDirectory: entry.isDirectory(),
    isSymbolicLink: entry.isSymbolicLink(),
  };
}

const files = {
  sep: path.sep,
  resolve: (...parts) => path.resolve(...parts),
  join: (...parts) => path.join(...parts),
  dirname: (target) => path.dirname(target),
  basename: (target) => path.basename(target),
  extname: (target) => path.extname(target),
  exists,
  async lstat(target) {
    const stat = await fsp.lstat(target);
    return {
      isFile: stat.isFile(),
      isDirectory: stat.isDirectory(),
      isSymbolicLink: stat.isSymbolicLink(),
      size: stat.size,
      mtimeMs: stat.mtimeMs,
    };
  },
  async stat(target) {
    const stat = await fsp.stat(target);
    return { size: stat.size, mtimeMs: stat.mtimeMs };
  },
  async readdir(target) {
    const entries = await fsp.readdir(target, { withFileTypes: true });
    return entries.map(entryFlags);
  },
  mkdir: (target, options) => fsp.mkdir(target, options),
  unlink: (target) => fsp.unlink(target),
  createReadStream: (target, options) => fs.createReadStream(target, options),
  createWriteStream: (target) => fs.createWriteStream(target, { flags: 'w' }),
};

module.exports = files;
