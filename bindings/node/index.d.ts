/// <reference types="node" />
import type { Buffer } from 'node:buffer';

export interface QueryOptions {
  globs?: readonly string[];
  exclude?: readonly string[];
  where?: string;
  hidden?: boolean;
  ignore?: boolean;
}

export interface SearchOptions {
  threads?: number;
  signal?: AbortSignal;
}

export class Query {
  constructor(options?: QueryOptions);
  search(cwd?: string | Buffer, options?: SearchOptions & { encoding?: 'string' }): AsyncGenerator<string, void, unknown>;
  search(cwd: string | Buffer | undefined, options: SearchOptions & { encoding: 'buffer' }): AsyncGenerator<Buffer, void, unknown>;
  search(cwd: string | Buffer | undefined, options: SearchOptions & { encoding: 'string' | 'buffer' }): AsyncGenerator<string | Buffer, void, unknown>;
}
