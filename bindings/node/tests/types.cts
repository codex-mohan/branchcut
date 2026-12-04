import branchcut = require('@branchcut/node');
const query = new branchcut.Query();
const paths: AsyncIterable<string> = query.search();
void paths;
