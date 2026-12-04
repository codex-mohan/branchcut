'use strict';

const { NativeQuery } = require('./branchcut.node');

class Query {
  #plan;

  constructor(options = {}) {
    this.#plan = new NativeQuery({
      globs: options.globs,
      exclude: options.exclude,
      predicate: options.where,
      hidden: options.hidden,
      ignore: options.ignore,
    });
  }

  async *search(cwd = '.', { threads = 1, encoding = 'string', signal } = {}) {
    if (encoding !== 'string' && encoding !== 'buffer') {
      throw new TypeError('encoding must be string or buffer');
    }
    signal?.throwIfAborted();
    const paths = this.#plan.search(cwd, threads, encoding === 'buffer');
    const abort = () => paths.close();
    signal?.addEventListener('abort', abort, { once: true });
    try {
      for (;;) {
        signal?.throwIfAborted();
        const path = await paths.next();
        signal?.throwIfAborted();
        if (path == null) return;
        yield path;
      }
    } finally {
      signal?.removeEventListener('abort', abort);
      paths.close();
    }
  }
}

module.exports = { Query };
