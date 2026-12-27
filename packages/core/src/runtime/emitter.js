'use strict';

class Emitter {
  constructor() {
    this._events = new Map();
  }

  on(event, listener) {
    if (typeof listener !== 'function') throw new TypeError('listener must be a function');
    const list = this._events.get(event);
    if (list) list.push(listener);
    else this._events.set(event, [listener]);
    return this;
  }

  addListener(event, listener) {
    return this.on(event, listener);
  }

  once(event, listener) {
    if (typeof listener !== 'function') throw new TypeError('listener must be a function');
    const wrapped = (...args) => {
      this.removeListener(event, wrapped);
      listener(...args);
    };
    wrapped.listener = listener;
    return this.on(event, wrapped);
  }

  removeListener(event, listener) {
    const list = this._events.get(event);
    if (!list) return this;
    for (let index = list.length - 1; index >= 0; index -= 1) {
      if (list[index] === listener || list[index].listener === listener) {
        list.splice(index, 1);
        break;
      }
    }
    if (!list.length) this._events.delete(event);
    return this;
  }

  off(event, listener) {
    return this.removeListener(event, listener);
  }

  removeAllListeners(event) {
    if (event === undefined) this._events.clear();
    else this._events.delete(event);
    return this;
  }

  listeners(event) {
    return [...(this._events.get(event) || [])].map((item) => item.listener || item);
  }

  listenerCount(event) {
    return (this._events.get(event) || []).length;
  }

  emit(event, ...args) {
    const list = this._events.get(event);
    if (!list || !list.length) return false;
    for (const listener of [...list]) listener(...args);
    return true;
  }
}

module.exports = { Emitter, EventEmitter: Emitter };
