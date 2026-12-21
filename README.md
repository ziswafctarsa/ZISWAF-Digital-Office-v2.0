# ZISWAF Digital Office 2.0

Internal ZISWAF CTARSA Foundation correspondence and secretariat application. **Stage 01.5 interactive UI prototype, not production software.** No old site, Google Sheets or Google Drive is modified.

## Development
- Node.js 24, npm, Git. Install using the committed lockfile.
- `npm ci`
- `npm run dev` — open http://localhost:5173.
- `npm run check` — policy unit tests, TypeScript check and production build.
- `npm run preview` — serve the built prototype.

No credentials are required for the prototype. Public preview uses synthetic receipt numbering. Local receipt configuration and historic counters stay in ignored local environment files. Never commit an actual .env, OAuth/service-role key, production workbook or archives. The GitHub target requested by the owner is `ziswafctarsa/ZISWAF-Digital-Office-v2.0`; the owner has authorized a public code repository, but the GitHub connector confirmed push permission on 2026-12-21. Never publish production data, source spreadsheet/Drive IDs, or credentials.

## Offline prototype
Run `npm run build` and `node scripts/offline-preview.mjs` to create a standalone HTML file. Open it in Chrome/Edge. All state is in memory; a refresh restores fictional records. No file contents are uploaded, no credentials are collected, and numbers are not officially issued.

See [Stage 01 review notes](docs/STAGE-01.md).

## Planned stages
00 kickoff and foundation → 01 review UI prototype → 02 Auth/database/RLS → 03 registers & numbering → 04 Drive & PDF → 05 reporting → 06 dry-run migration & UAT → 07 controlled go-live → 08 secretariat → 09 optional integrations.

See [kickoff log](docs/KICKOFF.md) and [architecture](docs/ARCHITECTURE.md). The authoritative PRD and detailed roadmap are maintained separately in the project workspace; no source links or personal data are bundled here.

## Preview lokal Tahap 01.5
Paket lokal menyertakan build `dist/` dan launcher Windows `BUKA-ZISWAF.cmd`. Ekstrak ZIP, klik launcher, lalu buka http://127.0.0.1:5173. Membutuhkan Node.js atau Python 3. Tidak perlu npm install untuk paket preview yang sudah dibuild.
Untuk pengembangan: `npm ci`, `npm run dev`. Lihat docs/STAGE-01.3.md.

## Tahap 01.5
Lihat [catatan pemulihan dan review](docs/STAGE-01.5.md).


## Acuan roadmap dan status
- [Roadmap produksi](docs/ROADMAP.md)
- [Status pengembangan dan gerbang persetujuan](docs/DEVELOPMENT-STATUS.md)

## Vercel preview
Import the repository using the ZISWAF CTARSA account. Framework Vite, Node.js 24, install command npm ci, build command npm run build, output directory dist. Leave the optional local receipt seed blank. This build contains synthetic demo data; Stage 02 authentication/database integration will be developed separately.
