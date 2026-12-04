# Branchcut for JavaScript and TypeScript

Compile a filesystem query once and stream its results through the native Rust engine.

```ts
import { Query } from '@branchcut/node';

const query = new Query({ globs: ['src/**/*.ts'], ignore: true });
for await (const path of query.search('.', { threads: 2 })) {
  console.log(path);
}
```

CommonJS callers can use `const { Query } = require('@branchcut/node')`. Options include `globs`, `exclude`, `where` (a Branchcut predicate expression), `hidden`, and `ignore` (Git and hierarchical `.ignore` rules). With a `where` expression, all supported entry types are eligible. Otherwise the query selects regular files by default.

Paths are relative to the supplied directory and have native separators. Traversal errors reject the iterator. Break out of the loop to stop traversal, or pass an `AbortSignal` as `signal`. Results are streamed in discovery order, which can vary across searches.

Set `encoding: 'buffer'` for lossless paths. The buffers contain native bytes on Unix and UTF-16LE code units on Windows. The search root also accepts a buffer in the same format. String output requires valid UTF-8 filenames on Unix.

Build and pack a package for the current OS, architecture and libc (on Linux) from the repository:

```sh
npm --prefix bindings/node run build
npm pack ./bindings/target/node-package
```

Install the resulting archive with `npm install ./branchcut-node-0.4.0.tgz`. TypeScript projects use `@types/node` for Node types such as `Buffer`. The addon requires Node.js 18 or later.
