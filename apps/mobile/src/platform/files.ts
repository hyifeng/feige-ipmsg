// @ts-nocheck
import { Buffer } from 'buffer';
import { Emitter } from '@feige/core';
import { FeigeNative } from './native';

function normalizePath(input) {
  const raw = String(input || '').replace(/\\/g, '/');
  const parts = raw.split('/');
  const output = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (output.length) output.pop();
      continue;
    }
    output.push(part);
  }
  return `/${output.join('/')}`;
}

function resolve(...parts) {
  let combined = '';
  for (const part of parts) {
    if (part == null || part === '') continue;
    const text = String(part).replace(/\\/g, '/');
    if (text.startsWith('/')) combined = text;
    else combined = combined ? `${combined}/${text}` : text;
  }
  return normalizePath(combined || '/');
}

function join(...parts) {
  const filtered = parts.filter((part) => part != null && part !== '').map((part) => String(part).replace(/\\/g, '/'));
  return normalizePath(filtered.join('/'));
}

function dirname(target) {
  const normalized = normalizePath(target);
  const index = normalized.lastIndexOf('/');
  if (index <= 0) return '/';
  return normalized.slice(0, index);
}

function basename(target) {
  const normalized = normalizePath(target);
  const index = normalized.lastIndexOf('/');
  return normalized.slice(index + 1);
}

function extname(target) {
  const base = basename(target);
  const index = base.lastIndexOf('.');
  if (index <= 0) return '';
  return base.slice(index);
}

class MobileWriteStream extends Emitter {
  constructor(target) {
    super();
    this.path = target;
    this.handle = null;
    this.queue = [];
    this.flushing = false;
    this.closed = false;
    this.ending = false;
    this.emptyWaiters = [];
    FeigeNative.openWrite(target).then((handle) => {
      this.handle = handle;
      this._flush();
    }).catch((error) => this._fail(error));
  }

  write(chunk) {
    if (this.closed || this.ending) return false;
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    this.queue.push(data);
    this._flush();
    return this.queue.length < 3;
  }

  end() {
    if (this.ending) return this;
    this.ending = true;
    this._flush();
    return this;
  }

  destroy() {
    if (this.closed) return this;
    this.closed = true;
    this.queue = [];
    const handle = this.handle;
    this.handle = null;
    if (handle != null) FeigeNative.closeWrite(handle).catch(() => {});
    return this;
  }

  _fail(error) {
    if (this.closed) return;
    this.closed = true;
    this.queue = [];
    this.emit('error', error instanceof Error ? error : new Error(String(error)));
  }

  async _flush() {
    if (this.flushing || this.closed) return;
    this.flushing = true;
    try {
      while (this.queue.length && this.handle == null && !this.closed) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      while (this.queue.length && !this.closed) {
        const chunk = this.queue.shift();
        await FeigeNative.writeChunk(this.handle, chunk.toString('base64'));
        if (this.queue.length < 2) this.emit('drain');
      }
      if (this.ending && !this.closed && this.queue.length === 0) {
        const handle = this.handle;
        this.handle = null;
        this.closed = true;
        if (handle != null) await FeigeNative.closeWrite(handle);
        this.emit('finish');
      }
    } catch (error) {
      this._fail(error);
    } finally {
      this.flushing = false;
      if (this.queue.length && !this.closed) this._flush();
    }
  }
}

function createReadStream(target, options = {}) {
  const chunkSize = Number(options.highWaterMark) || 64 * 1024;
  const startOffset = Number(options.start) || 0;
  const state = { destroyed: false, offset: startOffset, stat: null, done: false };
  const stream = {
    get destroyed() { return state.destroyed; },
    destroy() { state.destroyed = true; state.done = true; },
    async next() {
      if (state.destroyed || state.done) return { done: true, value: undefined };
      if (!state.stat) state.stat = await files.stat(target);
      if (state.offset >= state.stat.size) {
        state.done = true;
        return { done: true, value: undefined };
      }
      const length = Math.min(chunkSize, state.stat.size - state.offset);
      const base64 = await FeigeNative.readChunk(target, state.offset, length);
      const chunk = Buffer.from(base64 || '', 'base64');
      if (!chunk.length) {
        state.done = true;
        return { done: true, value: undefined };
      }
      state.offset += chunk.length;
      return { done: false, value: chunk };
    },
  };
  if (typeof Symbol !== 'undefined' && Symbol.asyncIterator) {
    stream[Symbol.asyncIterator] = () => stream;
  }
  return stream;
}

const files = {
  sep: '/',
  resolve,
  join,
  dirname,
  basename,
  extname,
  async exists(target) {
    return !!(await FeigeNative.exists(target));
  },
  async lstat(target) {
    return FeigeNative.statFile(target);
  },
  async stat(target) {
    const info = await FeigeNative.statFile(target);
    return { size: info.size, mtimeMs: info.mtimeMs };
  },
  async readdir(target) {
    return FeigeNative.listDir(target);
  },
  async mkdir(target, options = {}) {
    await FeigeNative.mkdirs(target);
  },
  async unlink(target) {
    await FeigeNative.deleteFile(target);
  },
  createReadStream,
  createWriteStream: (target) => new MobileWriteStream(target),
};

export { files };
