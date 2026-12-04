# Branchcut for Python

Compile a filesystem query once and stream its results through the native Rust engine.

```python
from branchcut import Query

query = Query(globs=["src/**/*.py"], ignore=True)
with query.search(".", threads=2) as paths:
    for path in paths:
        print(path)
```

Options include `globs`, `exclude`, `where_` (a Branchcut predicate expression), `hidden`, and `ignore` (Git and hierarchical `.ignore` rules). With a `where_` expression, all supported entry types are eligible. Otherwise the query selects regular files by default.

Paths are `pathlib.Path` objects relative to the supplied directory. On Unix, use `os.fsencode(path)` to recover the original bytes, including filenames with invalid UTF-8. Traversal errors raise `OSError`. Use the context manager or call `close()` if you stop consuming results early. Discovery order can vary across searches.

From the repository, build and install a wheel for the current platform:

```sh
maturin build --locked --release --manifest-path bindings/python/Cargo.toml
python -m pip install path/to/branchcut-0.3.0-cp310-abi3-platform.whl
```

The wheel targets CPython 3.10 and later.
