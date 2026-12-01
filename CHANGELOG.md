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

- **Menu settings ikut desktop**: Tab pill diganti teks, sama kayak nav desktop. Header dan lebar halaman ikut `max-w-7xl`. Kartu settings jadi jendela kertas, judul seksinya mono kecil.
  - **Alasan**: Settings masih kelihatan kayak komponen shadcn di atas grid, sementara desktop sudah teks dan jendela.
  - **Progress**: Nav dan kulit `/settings`. Form di dalamnya tidak dirombak satu-satu. Menu organization belum disentuh.

- **Rail muat satu layar**: Audit cuma 3 baris terakhir. Checkpoint cuma yang terbaru, plus form save. Machine dan `mcp.json` dilipat, ringkasannya tetap kebaca. Tidak ada scrollbar di dalam lembar.
  - **Alasan**: Slider di rail bikin desktop terasa sempit. NN/g dan Carbon: jangan sembunyikan yang sedang ditonton, lipat yang sekunder. Tabs malah nyembunyiin judulnya.
  - **Progress**: Visual rail `/desktop`. Data tidak berubah. Buka "earlier" tetap memanjangkan halaman, bukan slider dalam.

- **Rail duduk di satu lembar**: Catatan kanan dibungkus satu `os-window`, biar grid kertas tidak motong teks. `mcp.json` jadi sumur di dalam lembar, bukan jendela kedua.
  - **Alasan**: Background halaman itu grid. Teks polos di atas garis kelihatan aneh. Empat jendela juga aneh. Satu permukaan yang nutup grid sudah cukup.
  - **Progress**: Visual rail `/desktop`.

- **Rail ikut pola docs, bukan landing hero**: Catatan (audit, checkpoint, machine) satu kolom dengan garis tipis. Yang berbingkai cuma `mcp.json`, sama kayak snippet di landing. Garis tape nyambung, bukan putus per baris.
  - **Alasan**: Inspo docs (Ollama, DigitalOcean, CircleCI) naruh copy di objek kode, dan rail-nya cuma teks. Empat heading setara tetap aneh walaupun kotaknya sudah dibuang. Granola dan grid kartu docs ditolak.
  - **Progress**: Visual rail `/desktop`. Data tidak berubah.

- **Rail desktop bukan tumpukan jendela**: Audit, checkpoint, machine, dan mcp duduk di kertas. Yang berbingkai cuma layar. Tape nunjukin jam di kiri, aksi di kanan. `human.human.takeover` jadi `human.takeover`.
  - **Alasan**: Empat `os-window` sama beratnya dengan desktop, jadi info yang sebenarnya sederhana kelihatan kayak empat aplikasi.
  - **Progress**: Visual rail `/desktop` saja. Isi datanya tidak berubah.

- **Dashboard desktop dirapikan**: Titlebar layar cuma lampu, alamat, status, dan take over. Pause, refresh, pop out, dan terminate pindah ke bar di bawahnya. Terminate nempel kanan. Rail machine jadi baris, bukan daftar longgar.
  - **Alasan**: Chrome jendela numpuk enam tombol, jadi layar bukan yang pertama kebaca. Status lock dobel dengan header.
  - **Progress**: Visual `/desktop` saja. Logika dan API tidak berubah. Belum dicek di browser.

- **Header produk satu baris**: Desktop, settings, dan org pakai bar yang sama dengan landing (`h-9`, blur, teks). Switcher org mengecil biar muat. Plan, teams, dan settings tidak numpuk jadi ikon.
  - **Alasan**: Bar 36px ketiban logo org 32px, pill, dan lima kontrol seberat. Kelihatan sesak, bukan rapi.
  - **Progress**: Selesai di desktop, settings, dan org. Landing tidak diubah.

- **Toggle ink di produk**: Tombol sun/moon yang sama dengan landing dipasang di header desktop dan settings. `data-ink` baru di-set setelah mount, biar SSR tidak mismatch.
  - **Alasan**: Hydration error di `/desktop` (`data-ink` server `paper`, client `ink`), dan toggle gelap/terang tidak ada di chrome produk.
  - **Progress**: Selesai di desktop, settings, dan org. Landing tetap pakai toggle lokalnya sendiri.

- **Desktop + settings ikut sistem landing**: `/desktop`, settings, dan org pakai canvas `data-marketing` (kertas, `os-window`, titlebar, `btn-aqua` / `btn-paper`, token yang sama). Bukan palet mesin gelap terpisah.
  - **Alasan**: UI produk melenceng dari landing — hex sendiri, jendela hitam, pill yang bukan sistem.
  - **Progress**: Chrome desktop dan shell settings/org/auth diselaraskan. Isi komponen Better Auth belum dirombak satu-satu; token shadcn di dalam canvas ikut kertas/cobalt. Landing page tidak diubah.

- **Landing page spacing**: Tightened spacing across Hero, Sandbox, Storyboard, Workflows, Pricing, FAQ.
  - **Alasan**: Review landing page find spacing issues — Sandbox top cramped, Storyboard rows too airy, Workflow cards cramped, FAQ first item open by default, Pricing CTA too small for mobile, Hero tagline mepet di bawah tombol.
  - **Progress**: `sandbox.tsx` `pt-2`→`pt-6`, `storyboard.tsx` `space-y-16 lg:space-y-24`→`space-y-12 lg:space-y-16`, `workflows-grid.tsx` `gap-4`→`gap-6`, `faq.tsx` default `openIndex` 0→null, `pricing.tsx` CTA `px-6 py-2 text-sm`→`px-8 py-2.5 text-base`, `hero.tsx` tagline `mt-4`→`mt-8`.
