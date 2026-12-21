# Tahap 00 — Kickoff

**Acuan:** PRD revisi 1.4, roadmap produksi. Project name and repository name supplied by owner. Repository remote requested: ziswafctarsa/ZISWAF-Digital-Office-v2.0.

| Checklist | Status |
|---|---|
| Scope P0 dan prioritas | Dikunci sebagai baseline PRD; perubahan berikutnya dicatat |
| Folder project, package manifests, lockfile, TypeScript, Vite | Disiapkan |
| Git lokal dan CI template | Disiapkan, remote belum tersinkron |
| Logo asli dari source | Diekstrak tanpa perubahan |
| Design direction | Usulan awal sesuai PRD: enterprise SaaS, biru-hijau-putih |
| Staging/production | Template Netlify terpisah, belum deploy |
| Sumber data 2 workbook dan 5 folder Drive | Terdaftar di PRD; tidak menyalin data produksi ke source |
| Kebijakan 50 MB dan rollover WIB | Konstanta dan unit test awal; integrasi sesungguhnya Tahap 04 |
| Repo GitHub | Terverifikasi public, izin push=false pada pemeriksaan awal; tunggu private dan write |
| Admin/pemilik approval, klasifikasi, SOP nomor, akses Drive | Konfirmasi sebelum integrasi produksi (tidak memblokir prototype data dummy) |
| Supabase, migrasi, Drive, auth nyata | Belum dilakukan; di luar Tahap 00 |

Gerbang lanjut Tahap 01: review scaffold dan arah desain, repo privat/write bila akan sinkron ke GitHub. Prototype tidak boleh memakai data riil. Jangan menyamakan scaffold/test domain dengan implementasi persuratan atau upload Drive.

## Verification run
- `npm run check`: PASS. Three domain tests, TypeScript compile, Vite production bundle.
- HTTP smoke test: PASS for root, compiled JS and original brand PNG.
- `npm audit --omit=dev`: returned 0 vulnerabilities at time of check (not a full security audit).
- No real auth, role/RLS, Google Drive uploads, annual scheduler, production numbering, staging or production deployment have been tested yet. Policies are model-level tests only.
