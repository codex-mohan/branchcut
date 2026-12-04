import { Query, type QueryOptions } from '@branchcut/node';
import { Buffer } from 'node:buffer';

const options = { globs: ['**/*.rs'], ignore: true } satisfies QueryOptions;
const query = new Query(options);
for await (const path of query.search()) path.toUpperCase();
for await (const path of query.search(Buffer.from('.'), { encoding: 'buffer' })) path.readUInt8();
