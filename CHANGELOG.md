# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Sync with the latest remote**: Fetched and fast-forward-merged `origin/devel` (commit `8151973`) into the local `devel` branch.
  - **Reason**: Bring the local tree in line with the latest commits on the remote so later work starts from that tree.
  - **Progress**: 15 commits added, no conflicts, clean work tree after the merge.

### Changed

- **Desktop and settings follow the landing system**: `/desktop`, settings, and org use the `data-marketing` canvas (paper, `os-window`, titlebar, `btn-aqua` / `btn-paper`, the same tokens). They do not use a separate dark machine palette.
  - **Reason**: The product UI had drifted from the landing page. It had its own hex values, a black window, and pills that were not the system.
  - **Progress**: Desktop chrome and the settings, org, and auth shells are aligned. The contents of the Better Auth components were not rebuilt one by one. shadcn tokens inside the canvas follow paper and cobalt. The landing page was not changed.
