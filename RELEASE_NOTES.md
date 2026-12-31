# Branchcut v0.4.2

This maintenance release aligns the crate and platform binaries at a single source revision.

- Fixed strict-mode narrowed traversal with one worker: unreadable ignore files now abort before emitting partial results in the regression case, matching multi-worker strict behavior.
- Added regression coverage for strict errors, narrowed roots, and traversal controls.
- Fixed compatibility with the current stable Clippy lint and aligned pre-release and release CI toolchain setup.
- Improved installation, feature and search workflow documentation; kept existing benchmark results attributed to the measured v0.4.0 revision.

The normal CLI still enables regex by default. The minimal build remains dependency-free.

Install a pinned release with `cargo install --locked branchcut --version 0.4.2`, or download the platform archive and verify its SHA-256 checksum.

Python and Node bindings remain source builds; no separate PyPI or npm publication is part of this release.
