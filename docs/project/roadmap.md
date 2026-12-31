---
title: Roadmap
description: Released features, work in development, and what comes next.
icon: Map
---

The [feature reference](../reference/feature-status.md) covers the published CLI. This roadmap also includes features in development.

## Status at a glance

| Area | Status | Meaning |
|---|---|---|
| Single-file competition artifact | Preserved | Tagged and retained as historical evidence |
| Modular Rust library and thin CLI | Implemented | Core traversal is independent of terminal presentation |
| Everyday filters | Implemented | Type, extension, size, time, case, depth, and hidden policy |
| Ignore policy | Implemented subset | Git sources and hierarchical `.gitignore`; optional `.ignore` and explicit higher-priority ignore files |
| Explain and why diagnostics | Implemented | Plan inspection and candidate-path explanation |
| Machine output and commands | Implemented | JSON Lines, NUL output, absolute paths, shell-free execution, batching, preview, and completions |
| Rust integrations | Implemented | Standalone path matcher, multi-root search, metadata-record visitors, and cooperative cancellation |
| Python SDK | Implemented, Windows x64 verified | Local wheels expose the Rust engine through PyO3, with reusable queries and streaming iteration. Registry distribution and Linux/macOS validation are pending. |
| JavaScript and TypeScript SDK | Implemented, Windows x64 verified | A locally built npm package exposes the Rust engine through Node-API, with async iteration and TypeScript declarations. Registry distribution and Linux/macOS validation are pending. |
| Parallel traversal | Implemented | Bounded workers, streaming coordinator, sequential compatibility fallback |
| Performance work | Measured on Windows | Raw results and losses retained; broader platforms remain separate evidence |
| Cross-platform confidence | Native CI passes | [Windows, Linux and Intel macOS](https://github.com/codex-mohan/branchcut/actions/runs/44349839187); release artifact builds remain separate gates |
| Release artifacts and packaging | [Latest published release](https://github.com/codex-mohan/branchcut/releases/latest) | Four target archives with SHA-256 checksums and regex in the default CLI |

## Completed foundations

1. Reproducible baseline and preserved competition artifact.
2. Matching, sorting, ignore, path, command, and error-semantics corrections.
3. Library extraction and focused source boundaries.
4. Everyday filters with metadata-aware evaluation.
5. Query explanations, candidate explanations, and named project profiles.
6. Dependable pipeline output and shell-free command workflows.
7. Measured sequential and parallel Rust-level optimization passes.
8. Opt-in literal content search integrated with path selection, exclusions, filters, and early stop.

## Current adoption work

The active phase is release quality and onboarding:

- validate everyday, developer, and power-user workflows with real users;
- expand public-repository and cross-platform benchmark evidence;
- keep tutorials and installation paths synchronized with tested behavior.

## Content search and regex in v0.4.0

`branchcut grep PATTERN [PATH...]` searches selected regular files with any/all/none selection, word/line bounds, inversion, context, case modes, encoding detection, stdin/path-list inputs, bounded workers, and exact limits. Results include text, JSONL, JSON, CSV, TSV, templates, match spans with pattern IDs, explanations, and summaries. The default CLI includes filename/path regex and line-oriented content regex.

Filename and metadata queries perform no content reads. The minimal build has a zero-crate dependency graph. Capture-group output, multiline content matching, and replacement remain candidates. See [content search and regex](../guides/content-search.md) for exact semantics and bounds. Publication status is established by the release tag and completed artifacts.

## Demand-driven candidates

These are not promises or current features:

- capture-group output, multiline content matching, and replacement;
- additional Git config conditions and advanced ignore escaping;
- richer command templates;
- indexing, watchers, or a GUI where a concrete workflow calls for them;
- optional integration crates outside the zero-crate core;
- specialized editor, harness, or agent adapters when a concrete service need exists.

The ordinary CLI remains a normal executable. Agents and scripts can consume its stdout, stderr, exit codes, JSON Lines, and NUL output without a separate protocol.

## Scope guardrails

- Keep the core engine and minimal CLI free of third-party crates.
- Do not trade documented semantics for new syntax.
- Keep losing benchmark results and environment limitations public.
- Preserve simple filename search while adding advanced capability.
