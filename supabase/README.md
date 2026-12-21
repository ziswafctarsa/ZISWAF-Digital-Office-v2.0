# Supabase Stage 02

Migration foundation and RLS are in `migrations/`. Local SQL regression tests run with `npm test` using PGlite and a minimal Auth role contract. Hosted Auth and API smoke tests are required separately. The synthetic staging seed in `seed/staging_demo.sql` is applied only after an active administrator profile exists. See `../docs/STAGE-02.md` for the access matrix and deployment steps.
