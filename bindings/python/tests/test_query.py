import os
from pathlib import Path
import tempfile
import unittest

from branchcut import Query


class QueryTests(unittest.TestCase):
    def test_compiled_query_rebases_with_ignores_and_predicate(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for name in ("first", "second"):
                source = root / name / "src"
                source.mkdir(parents=True)
                (source / "keep.txt").write_text("hello")
                (source / "skip.txt").write_text("hello")
                (source / "empty.txt").touch()
                (root / name / ".ignore").write_text("skip.txt\n")

            query = Query(globs=["src/**/*.txt"], where_="size >0B", ignore=True)
            for name in ("first", "second"):
                with query.search(root / name, threads=2) as paths:
                    self.assertEqual(list(paths), [Path("src/keep.txt")])

    def test_errors_and_early_close(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for i in range(100):
                (root / f"{i}.txt").touch()
            query = Query()
            with query.search(root) as paths:
                self.assertIsInstance(next(paths), Path)
            self.assertEqual(list(paths), [])
            self.assertEqual(len(list(query.search(root))), 100)
            with self.assertRaises(OSError):
                list(query.search(root / "missing"))
            with self.assertRaises(ValueError):
                Query(where_="(")

    @unittest.skipUnless(os.name == "posix", "native byte filenames are Unix-specific")
    def test_preserves_unix_filename_bytes(self):
        with tempfile.TemporaryDirectory() as temp:
            filename = b"bad-\xff.txt"
            with open(os.path.join(os.fsencode(temp), filename), "wb"):
                pass
            self.assertEqual([os.fsencode(path) for path in Query().search(temp)], [filename])


if __name__ == "__main__":
    unittest.main()
