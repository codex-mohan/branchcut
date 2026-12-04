# Branchcut v0.4.0

Branchcut now ships one command for filename and content searches, with regex included by default.

- Use the Cargo `full` feature for the standard CLI, or build with `--no-default-features` for a dependency-free binary.
- Combine metadata and path tests with grouped predicates. Run `branchcut` without arguments to see help.
- Build native Python and Node.js query bindings from source. The Node.js package includes TypeScript declarations.

```sh
branchcut config
branchcut find config src/
branchcut grep -i -C 2 'connection refused' logs/
branchcut find -E '^test_.*[.]py$' tests/
branchcut grep -E 'ERROR [0-9]+' logs/
```

- `find` and `grep` take the pattern first and optional input paths after it. `grep` accepts `-` for stdin and returns 0 for a match, 1 for no match, and 2 for errors.
- Search results include line and byte column, context, matched spans, per-file counts, and matching or nonmatching file lists. Use streaming JSON Lines, JSON, CSV, TSV, plain text templates, or NUL-delimited paths.
- Search BOM-marked UTF-8 and UTF-16, Latin-1, Windows-1252, raw bytes, or a preprocessor's output. Compression support uses external decompressors.
- Literal scans share work across patterns, borrow complete lines from the read buffer, and use bounded parallel file scanning where applicable.
- The default build exposes regular expressions for filenames, paths, and individual content lines through `find -E` and `grep -E`. Build with `--no-default-features` for a dependency-free executable. Regex captures and multiline matches are outside this release.

Download one of the Windows x64, Linux x64, macOS Intel, or macOS Apple Silicon archives. Each includes the Branchcut executable and its third-party license notices. Verify the archive with `SHA256SUMS`, extract it, and add the executable to your `PATH`.

If an old command searched for `grep` or `find` alongside other positional terms, put `--` before those terms to force the original filename search. Use `branchcut -- grep` to search for a filename containing the word grep.
