# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Sync remote dengan yg terbaru**: Fetched and fast‑forward‑merged `origin/devel` (commit `8151973`) into the local `devel` branch.
  - **Alasan**: Menyelaraskan kode lokal dengan perubahan terbaru di repositori remote sehingga fitur dan perbaikan terbaru tersedia untuk pengembangan selanjutnya.
  - **Progress**: 15 commit ditambahkan, tidak ada konflik, pohon kerja bersih setelah merge.

### Changed

- **Landing page spacing**: Tightened spacing across Hero, Sandbox, Storyboard, Workflows, Pricing, FAQ.
  - **Alasan**: Review landing page find spacing issues — Sandbox top cramped, Storyboard rows too airy, Workflow cards cramped, FAQ first item open by default, Pricing CTA too small for mobile, Hero tagline mepet di bawah tombol.
  - **Progress**: `sandbox.tsx` `pt-2`→`pt-6`, `storyboard.tsx` `space-y-16 lg:space-y-24`→`space-y-12 lg:space-y-16`, `workflows-grid.tsx` `gap-4`→`gap-6`, `faq.tsx` default `openIndex` 0→null, `pricing.tsx` CTA `px-6 py-2 text-sm`→`px-8 py-2.5 text-base`, `hero.tsx` tagline `mt-4`→`mt-8`.
