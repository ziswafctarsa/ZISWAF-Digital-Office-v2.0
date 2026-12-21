# Architecture — Stage 00 decisions

- React, TypeScript, Vite, Node 24, npm lockfile. UI prototype and design system are Stage 01. Do not install libraries not yet needed.
- Planned hosting: new Netlify staging and production targets, independent of existing deployed app; no deployment attempted.
- Planned DB: Supabase PostgreSQL + Auth with RLS deny by default, atomic numbering RPC/idempotency, metadata only. No live project provisioned.
- Backend-only Google Drive integration: 5 independent parent folders configured through private environment; year folder YYYY per parent, timezone Asia/Jakarta, annual ensure plus fallback on upload. 50 MB/file (50,000,000 bytes). File contents must not be stored in database or passed in oversized JSON. Access checked by provider gateway; no anonymous links.
- Official numbers: 02/03/04 counter families, SM agenda and proposal agenda, scope per SOP after historical reconciliation. 02.512 is not a seed. No real issuing before cutover.
- Auth and access roles: administrator, secretariat, division staff, leadership and auditor; proposal/draft/approval/disposition scoped to authorized actors.
- All source data migration stays in staging and read-only legacy inventory until approval. No default passwords, no secret in repository. Stage 00 only uses a small development shell, three pure domain tests, CI config, and branding asset. No mock login or live record.
- Light visual direction: blue/teal, green, white and enterprise SaaS. Design tokens provisional until Stage 01 review.
