---
title: Traversal ablations before planner changes
description: Compare common-prefix planning, explicit roots, and first-result latency on the same fixture.
---

The baseline uses Branchcut v0.4.0 (`6b5bf965880a109e0eec36959becd2eacf460024`) on Windows 11 and NTFS. The compact fixture has 30,720 visible files across 20 `packages` projects and four `tools` projects. The wide fixture adds 4,096 unrelated files at each of two shared ancestors, the fixture root and `packages/`. Every CLI sample checks the complete normalized path set, or the exact count, validity and uniqueness of a limited result. [Compact samples](https://github.com/codex-mohan/branchcut/blob/master/benchmarks/results/2026-12-05-traversal-observations.json) · [Wide samples](https://github.com/codex-mohan/branchcut/blob/master/benchmarks/results/2026-12-05-traversal-observations-wide.json)

Each CLI workload uses three warmups and nine fresh-process samples. Workloads rotate through the timing order. CLI timings include launch, absolute path formatting, statistics and output capture. The warm probe reuses a compiled Rust query and checks the result count in nine timed iterations per workload. It records time to first callback and traversal counters. The two timings cover different work, so their difference cannot isolate launch cost. Filesystem cache state was uncontrolled.

The explicit-root arms use the existing `--search-path` and `Query::compile_roots` interfaces. They include the current implementation's per-root validation and lexical deduplication overhead. These measurements indicate how much traversal work a future planner could avoid.

## Compact fixture

Each pair reads combined globs first and explicit roots second. Timing is the median in milliseconds. Counters come from the warm engine probe.

| Root ablation | Matches | CLI ms | Engine ms | Directories opened | Entries inspected | Metadata calls |
|---|---:|---:|---:|---:|---:|---:|
| Two siblings | 640 | 41.96 → 44.37 | 2.456 → 3.764 | 12 → 8 | 1,320 → 1,287 | 2 → 4 |
| Two disjoint | 640 | 44.64 → 42.87 | 3.116 → 2.544 | 13 → 8 | 1,325 → 1,287 | 1 → 4 |
| Four disjoint | 1,280 | 46.42 → 50.09 | 5.089 → 7.914 | 23 → 16 | 2,621 → 2,573 | 1 → 8 |
| Ancestor and descendant | 640 | 42.92 → 45.90 | 2.009 → 5.830 | 12 → 14 | 1,294 → 1,934 | 3 → 4 |
| Two disjoint with ignores and exclusions | 318 | 47.28 → 45.67 | 7.427 → 6.635 | 9 → 4 | 685 → 647 | 1 → 4 |

The single-prefix control took 41.49 ms in the CLI and 2.058 ms in the warm engine. The four-root case shows why directory opens alone are an insufficient acceptance metric. The overlap case shows the cost of revisiting entries even when the output is correctly deduplicated.

### First ten and broad controls

| Workload | Workers | CLI total ms | CLI first output chunk ms | Engine total ms | Engine first callback ms | Entries inspected |
|---|---:|---:|---:|---:|---:|---:|
| First ten | 1 | 40.97 | 38.26 | 0.536 | 0.486 | 24 |
| First ten | 4 | 41.55 | 38.91 | 1.688 | 1.307 | 131 |
| First ten | Auto | 41.81 | 39.65 | 2.822 | 1.869 | 161 |
| Broad output | 1 | 185.92 | 37.34 | 59.975 | 0.644 | 30,965 |
| Broad output | Auto | 108.61 | 40.94 | 14.328 | 1.623 | 30,965 |

The `--version` median was 36.05 ms. Single-worker traversal inspected fewer entries for the first ten, while automatic workers completed broad output sooner. The CLI first chunk includes buffering and process launch. The engine first callback measures result delivery inside the library.

## Wide-ancestor fixture

| Root ablation | Matches | CLI ms | Engine ms | Directories opened | Entries inspected | Metadata calls |
|---|---:|---:|---:|---:|---:|---:|
| Two siblings | 640 | 50.48 → 43.38 | 9.020 → 3.762 | 12 → 8 | 9,512 → 1,287 | 2 → 4 |
| Two disjoint | 640 | 50.18 → 44.73 | 8.226 → 3.860 | 13 → 8 | 9,517 → 1,287 | 1 → 4 |
| Four disjoint | 1,280 | 54.92 → 52.02 | 12.750 → 5.408 | 23 → 16 | 10,813 → 2,573 | 1 → 8 |
| Ancestor and descendant | 640 | 48.80 → 47.89 | 8.382 → 3.771 | 12 → 14 | 9,486 → 1,934 | 3 → 4 |
| Two disjoint with ignores and exclusions | 318 | 58.44 → 47.71 | 16.445 → 4.645 | 9 → 4 | 8,877 → 647 | 1 → 4 |

The same single-prefix query inspected exactly 8,192 more entries than on the compact fixture even though it opened the same seven directories. `prepare_root` examines ancestor entries to verify the case-sensitive spelling of each literal prefix component. A direct Windows path lookup for `SRC` succeeded in the source checkout, while the case-sensitive glob `SRC/**/*.rs` returned zero results. The equivalent lowercase glob and the case-insensitive uppercase glob both returned 38. Explicit `--search-path SRC` with `**/*.rs` also returned 38. The explicit-root arm shows potential savings from avoiding ancestor scans. An automatic planner must still enforce the glob's case semantics.

| Workload | Workers | CLI total ms | CLI first output chunk ms | Engine total ms | Engine first callback ms | Entries inspected |
|---|---:|---:|---:|---:|---:|---:|
| First ten | 1 | 48.12 | 46.12 | 7.349 | 7.259 | 8,216 |
| First ten | 4 | 46.43 | 43.84 | 6.894 | 6.477 | 4,203 |
| First ten | Auto | 45.52 | 43.02 | 8.003 | 6.860 | 4,365 |
| Broad output | 1 | 208.37 | 37.01 | 65.548 | 0.641 | 39,157 |
| Broad output | Auto | 121.27 | 40.63 | 30.332 | 1.311 | 39,157 |

The `--version` median was 36.63 ms. The wide tree changes the first-ten worker ranking. Four workers had the lowest warm-engine median, while automatic workers had the lowest CLI median. These results leave the default policy open across other tree shapes.

## Implications for the planner

- First isolate the cost of validating literal-prefix spelling. A candidate implementation must preserve exact case, ignore inheritance, symlinks, and strict filesystem-error handling. Include a wrong-case prefix and a missing prefix in its regression tests.
- Compare three arms after implementation: the current common-prefix engine, the current explicit-root proxy, and the new internal plan. Keep overlapping roots in the matrix to catch duplicate traversal. Report entry counts and metadata calls with timing so result deduplication cannot hide repeat work.
- Use both compact and wide fixtures. Explicit roots lost on compact sibling, four-root, and overlap cases despite winning on wide ancestors. Repeat on real repositories and across platforms before changing defaults or making a release-wide claim.

## Reproduction

Build the probe against the same release source as the CLI. The observation runner takes the CLI executable, the probe executable, and the output path, in that order.

```sh
cargo build --release --locked --example measure_engine
node scripts/observe-traversal.mjs PATH_TO_V040_CLI PATH_TO_PROBE benchmarks/results/TRAVERSAL_RECORD.json
node scripts/observe-traversal.mjs PATH_TO_V040_CLI PATH_TO_PROBE benchmarks/results/TRAVERSAL_WIDE_RECORD.json wide
```

For the original run, the probe was built from a `git archive` of v0.4.0 with the updated example copied in. The raw record includes executable and benchmark-source checksums.
