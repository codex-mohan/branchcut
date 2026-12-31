# Branchcut v0.4.1

A maintenance release that aligns the published crate and platform binaries at a single source revision.

- Fixed strict-mode narrowed traversal with one worker: unreadable ignore files now abort before emitting partial results in the regression case, matching multi-worker strict behavior.
- Added regression coverage for strict errors, narrowed roots, and traversal controls.
- Improved installation, feature and search workflow documentation; kept existing benchmark results attributed to the measured v0.4.0 revision.

The normal CLI still enables regex by default. The minimal build remains dependency-free.

Install a pinned release with `cargo install --locked branchcut --version 0.4.1`, or download the platform archive and verify its SHA-256 checksum.

Python and Node bindings remain source builds; no separate PyPI or npm publication is part of this release.
