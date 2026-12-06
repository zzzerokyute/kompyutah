# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Lisensi ganda MIT atau Apache-2.0, plus dokumen kontribusi**: `LICENSE-MIT` dan `LICENSE-APACHE` menggantikan pernyataan proprietary di README. `CONTRIBUTING.md` mencatat setup, perintah dari `package.json`, dan aturan PR (changelog dengan alasan dan progress, base branch `devel`). README menautkan https://kompyutah.com dan menyebut noVNC, microsandbox, dan MCP sebagai desktop default. `.gitignore` tetap mengabaikan `.env*` dan menambah nama file kunci privat.
  - **Alasan**: Pemilik repo menyetujui lisensi ganda supaya kode boleh dipakai di bawah MIT atau Apache-2.0. Dokumen kontribusi tetap perlu supaya orang yang mengkloning repo tahu cara menjalankannya.
  - **Progress**: Selesai. Teks Apache-2.0 disalin dari https://www.apache.org/licenses/LICENSE-2.0.txt. Hak cipta MIT memakai `Copyright (c) 2026 Kompyutah`, sama dengan footer situs. `pnpm install`, `pnpm typecheck`, `pnpm lint`, dan `pnpm build` lulus pada commit dokumen sebelumnya. Build tetap selesai walaupun Postgres tidak jalan, dengan log `ECONNREFUSED` saat seed OAuth. `docker compose` dan `pnpm dev` tidak dijalankan karena Docker tidak terpasang.

- **PostHog `ui_host` saat ingest lewat proxy**: `posthog.init` mengirim `ui_host` supaya toolbar dan tautan membuka app PostHog, bukan host API. Host UI `https://eu.posthog.com` hanya kalau API host persis `https://eu.i.posthog.com`. Selain itu `https://us.posthog.com`, termasuk proxy `https://t.kompyutah.com`. `NEXT_PUBLIC_POSTHOG_UI_HOST` menimpa asal URL `http` atau `https` yang valid. Nilai rusak diabaikan. CSP tetap memakai origin proxy di `script-src` dan `connect-src` karena proxy juga mengirim `/static`. Host asset bawaan tidak ditambahkan kalau origin tidak ada di peta.
  - **Alasan**: Deploy akan set `NEXT_PUBLIC_POSTHOG_HOST=https://t.kompyutah.com`. Tanpa `ui_host`, toolbar mengarah ke proxy. Tanpa origin proxy di CSP, skrip dan ingest diblokir.
  - **Progress**: Selesai. `NEXT_PUBLIC_*` tetap di-inline saat build.

- **PostHog di klien, mati kalau key kosong**: `posthog-js` di-init dari `instrumentation-client.ts` hanya kalau `NEXT_PUBLIC_POSTHOG_KEY` terisi. Host dari `NEXT_PUBLIC_POSTHOG_HOST`, default `https://us.i.posthog.com`. Pageview mengikuti default SDK `2026-08-30` (`history_change`). User yang login di-identify pakai id Better Auth, tanpa email. Sign-out dan sesi yang sudah identified lalu kosong memanggil `reset`. Path dokumen `/api/desktop/vnc/` tidak di-init. CSP aplikasi menambah host ingest dan asset PostHog di `connect-src` dan `script-src` hanya saat key terisi. CSP noVNC tidak berubah.
  - **Alasan**: Butuh analytics produk yang tidak mengirim apa-apa dan tidak melonggarkan CSP selama env belum di-set. Dokumen noVNC punya CSP sendiri dan tidak boleh memuat skrip PostHog.
  - **Progress**: Selesai. `NEXT_PUBLIC_*` di-inline saat build, jadi ganti key atau host butuh rebuild.

- **Handoff di `/desktop`**: Selama `request_human` masih terbuka, bingkai desktop beraksen dan bar handoff di chrome, di atas VNC tanpa menutup layar. Banner menampilkan alasan yang sudah dibersihkan dari URL, aksi terakhir kalau ada, dan batas waktu kalau notice membawa `expiresAt`. `Take control` memakai toggle yang sama lalu fokus ke iframe. `Done, hand back` dan `Can't do this` memanggil `POST /api/desktop/help/resolve` (atau rute tim yang setara), melepas takeover milik penonton, dan menulis audit. Status `declined` plus catatan opsional kembali lewat `check_human_status`. Untuk 2FA, passkey, dan SSO, screenshot serta baca browser/UI berhenti hanya setelah orang memegang kontrol. Tab tersembunyi yang sudah mengizinkan notifikasi menampilkan Notification. Judul tab jadi `⏸ needs you · …` dan kembali setelah selesai. Toast `Agent resumed` muncul saat antrean kosong. Baris `human.help.*` di audit tape jadi kartu, dengan durasi untuk yang selesai.
  - **Alasan**: Banner teks di atas halaman tidak menjelaskan apa yang diminta agent, dan melepaskan kontrol adalah satu-satunya cara menyelesaikan bantuan. Orang yang tab-nya tertutup tidak melihat permintaan itu.
  - **Progress**: Selesai. Tidak ada batas waktu otomatis di server, jadi banner menyembunyikan baris timeout sampai `expiresAt` terisi. Izin notifikasi hanya diminta dari tombol di banner.

### Fixed

- **Banner handoff tidak menutup layar**: Bar handoff duduk di chrome, di atas iframe, satu baris alasan terpotong plus satu baris aksi. Layar VNC tetap penuh.
  - **Alasan**: Banner absolut menutup setengah desktop, termasuk dialog passkey yang harus diklik.
  - **Progress**: Selesai.

- **noVNC di `/desktop` boleh menjalankan skrip inline `vnc.html`**: respons `/api/desktop/vnc/<id>/` memakai CSP sendiri. `script-src` memuat `'self'` plus hash sha256 skrip modul inline noVNC 1.6.0-2 (Debian Trixie), jadi impor `app/`, `core/`, dan `vendor/` lolos. `style-src`, `img-src`, `font-src`, dan `default-src` tetap `'self'` (gambar juga `blob:` dan `data:`). `connect-src` memuat `'self'` dan `wss://` atau `ws://` host halaman itu. CSS, ikon, font Orbitron, dan bell same-origin ikut `'self'`. CSP aplikasi lain tidak berubah.
  - **Alasan**: Safari menolak skrip di `vnc.html:51` karena CSP jalur itu hanya `script-src 'self'`. noVNC tidak pernah boot, jadi tidak ada permintaan websockify.
  - **Progress**: Selesai.

- **noVNC di `/desktop` nyambung ke websockify**: `path` di URL iframe sekarang absolut (`/api/desktop/vnc/<desktopId>/websockify`).
  - **Alasan**: noVNC 1.6 (paket Debian Trixie) memakai host kosong, lalu `new URL(path, location.href)`. Path relatif menempel di folder `vnc.html`, jadi browser membuka `/api/desktop/vnc/<id>/api/desktop/vnc/<id>/websockify`. Hook upgrade tidak mengenali path itu. Next 16 menutup socket karena route `/api` cocok, dan x11vnc tidak pernah melihat klien. Halaman HTTP tetap 200, jadi viewer berhenti di titik loading dengan status `running · watching`.
  - **Progress**: Selesai. Bukan konfigurasi Traefik atau Cloudflare. Upgrade tanpa sesi ke path yang benar tetap 401.

### Added

- **Workflow self-hosted memuat `kompyutah-desktop:local` ke container nightly**: `.github/workflows/desktop-image.yml` membangun target `microsandbox` di runner `kompyutah-host`, lalu `msb image load` di container nightly.
  - **Alasan**: Repo privat. Tidak ada menit Actions untuk runner GitHub-hosted.
  - **Progress**: Selesai. File workflow dan bagian README. Desktop yang sudah ada harus dibuat ulang setelah image baru dimuat.

- **Favicon kucing isi**: Ikon app dan Apple touch icon memakai siluet kucing yang sama dengan logo header, diisi tinta supaya tetap kebaca di 16px. Mata dilubangi, senyum tetap garis kertas.
  - **Alasan**: Garis tipis logo header hilang begitu diperkecil jadi favicon.
  - **Progress**: Selesai.

- **noVNC lewat origin aplikasi**: `/desktop` memuat noVNC dari `/api/desktop/vnc/<desktopId>/vnc.html`. WebSocket-nya same-origin ke `/api/desktop/vnc/<desktopId>/websockify`, lalu di-pipe ke `127.0.0.1` port `20000`–`20999`. Butuh sesi Better Auth dan lolos `authorizeDesktopStream`. E2B tetap URL-nya sendiri. `MICROSANDBOX_VNC_BIND` tetap `127.0.0.1`.
  - **Alasan**: Di Coolify di belakang Traefik dan tunnel Cloudflare, browser remote tidak bisa membuka port noVNC di dalam container. Host networking dan port VNC publik tidak dipakai.
  - **Progress**: Selesai. `MICROSANDBOX_VNC_HOST` yang bukan loopback tetap iframe langsung untuk dev lokal.

- **Desktop default-nya microsandbox**: `DESKTOP_RUNTIME` kosong atau tidak di-set mem-boot image OCI `infra/microsandbox/desktop` (Xvfb, Chrome CDP `127.0.0.1:9222`, noVNC di port tamu `6080`). Host mempublikasikan port di `20000`–`20999`. `DESKTOP_RUNTIME=e2b` tetap memilih E2B. Tanpa `E2B_API_URL` dan `E2B_API_KEY` aplikasi tetap jalan.
  - **Alasan**: Stack E2B berat untuk di-deploy di Coolify. Desktop, takeover, dan `submit_code` harus bisa jalan di host CachyOS yang cuma punya `/dev/kvm`.
  - **Progress**: Image tamu menyamai kontrak E2B yang dipakai tool MCP: `agent-browser`, `agent-desktop` (AT-SPI/D-Bus), `xdotool`, `scrot`, ImageMagick, `xfce4-terminal`, `pcmanfm`, `git`, `python3`, `jq`, Chrome headed di `127.0.0.1:9222`, dan mise (`node@24`, `pnpm`, `bun`, `glow`, `uv`, `ripgrep`) karena `desktop_shell` menolak paket manager lain. Coolify: `--device /dev/kvm --network host`, volume `MSB_HOME=/var/lib/microsandbox`, lalu `msb image load` sekali. Satu desktop memakai `MICROSANDBOX_DESKTOP_MEMORY_MIB` (default 1536, sediakan sekitar 2 GiB bersama Chrome).

- **Antarmuka `DesktopRuntime` untuk desktop**: Panggilan desktop lewat `getDesktopRuntime()` dengan adapter E2B. Di langkah antarmuka default masih `e2b` dan perilaku desktop tetap sama.
  - **Alasan**: Satu batas runtime supaya PR berikutnya bisa menambah backend tanpa menyentuh rute desktop/MCP lagi.
  - **Progress**: Tipe, parser, adapter E2B, dan pemindahan klien E2B selesai. `run` membawa stdin untuk `submit_code`.

- **Kode lewat elicitation dan banner di /desktop**: Kalau klien MCP mengumumkan elicitation form, `request_human` untuk 2FA meminta kode lewat form dengan pesan template. Penolakan kembali ke pesan yang sama. `/desktop` menampilkan banner jenis tantangan dan host selama permintaan masih pending.
  - **Alasan**: Pengguna harus melihat bahwa desktop menunggu, dan klien yang mendukung elicitation bisa memasukkan kode tanpa menyalin teks halaman.
  - **Progress**: Elicitation dan banner selesai. Notifikasi email atau push belum.

- **Petunjuk halaman 2FA/captcha/SSO**: Hasil screenshot dan navigasi browser menambahkan kalimat untuk memanggil `request_human` kalau URL atau HTML terlihat seperti OTP, captcha, atau SSO. Instruksi MCP dan deskripsi tool melarang tebak, resend, dan login ulang. Tidak ada kunci otomatis.
  - **Alasan**: Agent sering mengklik resend atau login ulang saat mentok, dan tidak ada sinyal server bahwa `request_human` adalah langkah yang benar.
  - **Progress**: Deteksi advisory dan teks instruksi selesai. Elicitation dan banner `/desktop` belum.

- **Agent bisa kirim kode atau cek status bantuan**: `submit_code` mengetik kode 2FA hanya kalau URL dan tab yang tersimpan masih terbuka, dan hanya untuk permintaan paling lama. `check_human_status` mengembalikan `pending`, `resolved`, atau `expired` tanpa menunggu. Lepas kontrol di `/desktop` menyelesaikan permintaan yang masih pending. Audit cuma menulis `code submitted`, bukan kode itu sendiri.
  - **Alasan**: Kode yang diketik ke tab yang sudah berganti, atau yang masuk ke log, bisa salah sasaran dan bocor.
  - **Progress**: Selesai untuk `submit_code`, `check_human_status`, dan resolusi saat human release. Petunjuk deteksi halaman dan elicitation belum.

- **Agent bisa minta bantuan manusia**: Tool MCP `request_human` menyimpan antrean bantuan per desktop (`2fa`, `captcha`, `sso`, `push`, `passkey`) plus URL dan tab saat diminta. Selama ada permintaan pending, tool yang mengubah desktop ditolak dengan pesan tunggu. Pesan yang di-relay ke user berasal dari template server (host, jenis, link `/desktop`, dan untuk 2FA opsi kirim kode).
  - **Alasan**: Agent yang ketemu 2FA, captcha, atau SSO tidak punya cara bersih untuk minta orang mengambil alih. Teks bebas dari agent atau halaman tidak boleh ikut ke user, karena itu jalur prompt injection.
  - **Progress**: Model, migrasi `human_help_request`, tool `request_human`, dan kunci antrean selesai. `submit_code` dan `check_human_status` belum mengetik atau mengubah status.

- **Sync remote dengan yg terbaru**: Fetched and fast‑forward‑merged `origin/devel` (commit `8151973`) into the local `devel` branch.
  - **Alasan**: Menyelaraskan kode lokal dengan perubahan terbaru di repositori remote sehingga fitur dan perbaikan terbaru tersedia untuk pengembangan selanjutnya.
  - **Progress**: 15 commit ditambahkan, tidak ada konflik, pohon kerja bersih setelah merge.

### Changed

- **Favicon mengikuti kucing header**: `app/favicon.ico` diganti dengan siluet `LogoMark` (16, 32, dan 48). `MarkIcon` untuk ikon app dan Apple touch icon memakai path yang sama.
  - **Alasan**: Browser memakai `app/favicon.ico` dulu. File itu masih ikon lama, jadi tab tidak ikut kucing header walaupun `app/icon.tsx` sudah berubah.
  - **Progress**: Selesai. Bentuknya diisi tinta supaya tetap kebaca di 16px.

- **RAM tamu microsandbox tetap 1536 MiB**: `MICROSANDBOX_DESKTOP_MEMORY_MIB` tidak naik ke 2048.
  - **Alasan**: Container `--memory=1536m --memory-swap=1536m` dengan Chrome di example.com dan Quickshell hidup punya puncak cgroup 360 MiB (`376967168` byte). `OOMKilled` false. Angka itu jauh di bawah 1536, jadi default tidak dinaikkan.
  - **Progress**: Selesai. Default di `server/env.ts`, `.env.example`, dan README tetap 1536.

- **Desktop microsandbox ikut tampilan Paper/Ink**: Image `kompyutah-desktop:local` di-build dari `infra/e2b/desktop-template/e2b.Dockerfile` target `microsandbox`. Wallpaper, Quickshell, font, ikon Papirus, dan tema Openbox datang dari stage yang sama dengan E2B. Direktori `infra/microsandbox/desktop` dihapus.
  - **Alasan**: Dockerfile bookworm terpisah membuat desktop microsandbox tetap openbox polos, sementara E2B sudah Paper/Ink. Dua sumber akan belah lagi.
  - **Progress**: Selesai. `KOMPYUTAH_GUEST=microsandbox` menambah Chrome `--no-sandbox --disable-gpu`, tunggu Xvfb/dbus yang gagal kalau socket tidak muncul, dan `/tmp/.X11-unix` mode 1777. Desktop jalan sebagai user container, root atau `agent`, supaya bus sesi dan `agent-desktop` satu uid. `MISE_INSTALL_PATH` ikut proses `sh`, bukan `curl`, supaya `mise` masuk `/usr/local/bin/mise`. Kontrak MCP tetap (CDP `127.0.0.1:9222`, `agent-browser`, `agent-desktop`, mise, VNC 5900, noVNC 6080). Desktop yang sudah ada harus dibuat ulang setelah `msb image load`.
- **Link X di footer**: `x (twitter)` mengarah ke `https://x.com/0xkyute`.
  - **Alasan**: Akun X yang dipakai sekarang `@0xkyute`, bukan `@kompyutah`.
  - **Progress**: Selesai di `components/marketing/shell.tsx`. Labelnya tetap `x (twitter)`.

- **Hero dan link GitHub**: Tiga tombol hero duduk satu baris (`open your desktop`, `watch it work`, `install mcp`). `install mcp` mengarah ke `/docs`. Caption di bawah tombol jadi satu baris. Footer dan ikon GitHub di pricing memakai `https://github.com/zzzerokyute` lewat `GITHUB_URL`.
  - **Alasan**: Caption di bawah masing-masing tombol lebih lebar dari tombolnya, jadi dua kalimat nempel jadi satu baris putus. Baris "one mcp endpoint" mengambang di bawahnya. Link GitHub masih ke username `zzzerokyute`.
  - **Progress**: Selesai di `components/marketing/hero.tsx`, `components/marketing/shell.tsx`, `components/marketing/pricing.tsx`, dan `lib/github-url.ts`.

- **Take control pindah ke bar bawah dan default watch-only**: Semua penonton desktop (termasuk pemilik) sekarang mulai dalam mode `Watching` dengan VNC `view_only=true` dan overlay pengunci input. Klik `Take control` di bar pil bawah membuka akses input pengguna sekaligus menjeda mutasi agent.
  - **Alasan**: Sebelumnya tombol `take over` di bilah atas hanya mengunci agent tanpa benar-benar mengunci/membuka kontrol input pengguna di desktop, dan posisinya lebih natural sebagai kontrol mengambang di bawah layar desktop.
  - **Progress**: Komponen `DesktopControlBar` baru, lock/unlock `readOnly` di server (`service.ts`, `index.ts`, `desktop.server.ts`), dan integrasi di `DesktopConsole` sudah selesai dan lolos typecheck/lint.

- **Tombol settings tidak nyatu ke kertas**: Daftar seksi duduk di permukaan putih. Bar yang pegang tombol simpan pakai chrome, bukan wash yang sama dengan halaman.
  - **Alasan**: Footer shadcn `bg-muted/50` dan nav transparan jatuh ke `--bg-paper`. Tombolnya kelihatan tidak ada.
  - **Progress**: Kulit `/settings` saja. Form tidak diubah.

- **Notice runtime bisa ditutup**: Banner "Desktop runtime is not configured" punya tombol tutup. Tutupnya ingat sampai tab ditutup.
  - **Alasan**: Notice itu menghalangi desktop kalau runtime memang belum dipasang.
  - **Progress**: Banner `/desktop` saja. Isi pesannya tidak berubah.

- **HP masuk settings lewat daftar**: Item settings di menu profil membuka daftar seksi dulu, bukan form akun. Link settings di header PC tetap ke akun.
  - **Alasan**: Di HP form akun menyembunyikan seksi lain. Orang perlu lihat you dan workspace sebelum masuk.
  - **Progress**: Query `menu=1` dari menu HP. Layout PC tidak berubah.

- **Settings satu pintu per lebar layar**: Di `/desktop`, PC tetap link `settings` di header. HP tidak punya gear; `settings` ada di menu profil. `teams` hilang dari header (org sudah di settings). Sign out pindah ke bawah menu profil, di PC dan HP.
  - **Alasan**: Label yang sama di header dan menu bikin dua pintu. Gear plus profil di HP dobel lagi. Teams cuma jalan lain ke settings.
  - **Progress**: Header `/desktop` dan baris menu di switcher. Halaman settings dan org tidak diubah.

- **Satu pintu settings**: Header tetap pintu settings. Menu profil/workspace tidak lagi punya link settings kedua. Di telepon, daftar seksi menggantikan form, bukan menumpuk di bawah header.
  - **Alasan**: Dua tombol settings di header bikin arah dobel. Menu seksi yang nempel di atas form bikin HP bertumpuk.
  - **Progress**: Header `/desktop` dan `/settings`, plus nav settings di lebar kecil. Form tidak dirombak.

- **Settings jadi meja, bukan brosur**: Grid marketing dilepas dari `/settings`. Nav vertikal (you / workspace), kolom form `max-w-2xl`, judul seksi kembali tinta 14px, kartu tanpa bayangan jendela.
  - **Alasan**: Tab horizontal yang wrap, judul 11px mono, dan form meregang di `max-w-7xl` di atas grid bikin settings kelihatan aneh. Jendela milik desktop, bukan form akun.
  - **Progress**: Kulit `/settings` saja. Form, plugin, dan `/organization` tidak dirombak.

- **README ikut kode sekarang**: Halaman, plan, API desktop/billing, SSE, dan syarat Postgres hidup. `docker-compose` disebut kalau plugin Compose tidak ada.
  - **Alasan**: README berhenti di gambaran awal. Setup gagal diam-diam kalau database mati (`Failed to get session`).
  - **Progress**: `README.md` saja. Infra E2B tetap di README-nya sendiri.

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

- **Header produk dikeratkan**: Tinggi `h-9` naik ke `h-11`, bg paper `/85` + blur jadi `/95` tanpa backdrop-blur, dan ditambah `shadow-sm` di bawah bar. Logo `tracking-tight` jadi `tracking-tighter`.
  - **Alasan**: Bar 36px terlalu sempit untuk kontrol sentuhan, blur kaca hiasan tanpa arah, dan tidak ada kedalaman di bawah bar lengket. Lebih tinggi, lebih solid, ada bayangan offset+blur.
  - **Progress**: Selesai di `components/product-header.tsx`, dipakai desktop, settings, dan org.

- **Modal terminate pakai kulit os-window**: Diganti shadcn `AlertDialog` (bg-red-500, text-muted-foreground, variant destructive) dengan dialog custom pakai `os-window`, `--fg-ink`, `--fg-muted`, `--accent-crimson`, dan tombol `paperPill`. Overlay bg-black/20 + backdrop-blur, close di luar kotak, input konfirmasi pakai border crimson.
  - **Alasan**: Modal terminate kelihatan seperti komponen shadcn generik (merah standar, abu-abu, tanpa bingkai jendela), bukan bagian dari dunia desain kompyutah (kertas, cobalt, crimson, os-window chrome).
  - **Progress**: Selesai di `components/desktop/desktop-console.tsx`. Hapus import `AlertDialog` + `AlertTriangle` yang tidak dipakai lagi.

- **Menu akun ikut kertas, bukan popover shadcn**: Token kertas/ink dipasang di `html[data-ink]` biar menu dan dialog yang di-portal ke `body` tidak jatuh ke palet shadcn. Panelnya jendela kertas (`os-window`), settings jadi tautan cobalt, create organization satu baris dengan lingkaran plus. Bukan font mono 11px ditimpa di atas baris avatar.
  - **Alasan**: Dropdown mount di luar `data-marketing`, jadi `--fg-ink` dan `.os-window` tidak kena. Tampilan jadi putih/abu shadcn di atas kertas.
  - **Progress**: `marketing.css`, `theme-provider.tsx` (`data-ink` di `<html>`), `organization-switcher.tsx`. Refresh sekali kalau menu masih warna lama.

- **Peringatan script next-themes**: Di client, tag anti-kedip `next-themes` dikasih `type="application/json"` biar React 19 tidak menganggapnya skrip yang harus dijalankan. Di server tetap skrip biasa.
  - **Alasan**: Next 16 + React 19 selalu log error di `ThemeProvider` karena `next-themes` 0.4.6 merender `<script>` di dalam komponen. Temanya tetap jalan; ini cuma noise.
  - **Progress**: `components/theme-provider.tsx`. Belum dicek overlay dev setelah refresh.

- **Toggle ink di produk**: Tombol sun/moon yang sama dengan landing dipasang di header desktop dan settings. `data-ink` baru di-set setelah mount, biar SSR tidak mismatch.
  - **Alasan**: Hydration error di `/desktop` (`data-ink` server `paper`, client `ink`), dan toggle gelap/terang tidak ada di chrome produk.
  - **Progress**: Selesai di desktop, settings, dan org. Landing tetap pakai toggle lokalnya sendiri.

- **Desktop + settings ikut sistem landing**: `/desktop`, settings, dan org pakai canvas `data-marketing` (kertas, `os-window`, titlebar, `btn-aqua` / `btn-paper`, token yang sama). Bukan palet mesin gelap terpisah.
  - **Alasan**: UI produk melenceng dari landing — hex sendiri, jendela hitam, pill yang bukan sistem.
  - **Progress**: Chrome desktop dan shell settings/org/auth diselaraskan. Isi komponen Better Auth belum dirombak satu-satu; token shadcn di dalam canvas ikut kertas/cobalt. Landing page tidak diubah.

- **Landing page spacing**: Tightened spacing across Hero, Sandbox, Storyboard, Workflows, Pricing, FAQ.
  - **Alasan**: Review landing page find spacing issues — Sandbox top cramped, Storyboard rows too airy, Workflow cards cramped, FAQ first item open by default, Pricing CTA too small for mobile, Hero tagline mepet di bawah tombol.
  - **Progress**: `sandbox.tsx` `pt-2`→`pt-6`, `storyboard.tsx` `space-y-16 lg:space-y-24`→`space-y-12 lg:space-y-16`, `workflows-grid.tsx` `gap-4`→`gap-6`, `faq.tsx` default `openIndex` 0→null, `pricing.tsx` CTA `px-6 py-2 text-sm`→`px-8 py-2.5 text-base`, `hero.tsx` tagline `mt-4`→`mt-8`.
