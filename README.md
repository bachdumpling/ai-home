# AI Home Sales Copilot (Vietnam MVP)

Mobile-first internal web app for sales reps to convert messy intake (chat + floorplan) into:
- structured lead brief,
- room concept renders,
- quick estimate quote,
- downloadable proposal PDF.

## Stack

- Next.js 14 App Router + TypeScript
- shadcn/ui (base-nova preset) + Tailwind
- Supabase (Postgres/Auth/Storage)
- Gemini API (configurable model IDs)
- Vercel-ready deployment

## Implemented API Routes

- `POST /api/projects`
- `GET /api/projects`
- `GET /api/projects/:id`
- `GET /api/projects/:id/assets`
- `POST /api/intake/parse-chat`
- `POST /api/intake/parse-floorplan`
- `POST /api/brief/confirm`
- `POST /api/scenarios/generate`
- `POST /api/quotes/generate-quick`
- `POST /api/proposals/generate-pdf`
- `GET /api/admin/styles/upsert`
- `POST /api/admin/styles/upsert`
- `GET /api/admin/pricebook/import`
- `POST /api/admin/pricebook/import`

## UI Pages

- `/` landing page
- `/projects` create/list projects
- `/projects/[id]` end-to-end workspace (intake -> brief -> style -> render -> quote -> proposal)
- `/admin` style preset + pricebook management

## Environment Variables

Copy `.env.example` to `.env.local` and fill values:

```bash
cp .env.example .env.local
```

Required for full functionality:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GOOGLE_API_KEY`

Optional:
- `SUPABASE_STORAGE_BUCKET` (default: `ai-home-assets`)
- `MODEL_TEXT_EXTRACTION`
- `MODEL_VISION_EXTRACTION`
- `MODEL_IMAGE_GENERATION` (supports comma-separated fallback list, e.g. `gemini-3-pro-image-preview,gemini-2.5-flash-image`)
- `MAX_GENERATIONS_PER_PROJECT`
- `GENERATE_IMAGE_MOCK=false` (set `true` only when you intentionally want placeholder mock renders)

## Database Setup (Supabase)

Run the SQL migration in:

- `supabase/migrations/20260209231500_init.sql`

It creates:
- all core tables,
- RLS enabled policies,
- storage bucket `ai-home-assets`,
- seed style presets + seed pricebook rows.

## Run Locally

```bash
npm install
npm run dev
```

Then open:
- `http://localhost:3000/projects`

## Quality Checks

```bash
npm run typecheck
npm run lint
npm run build
```

All three pass in current repo state.

## Notes

- Proposal send is manual by design (sales rep downloads and shares externally).
- Quote is quick estimate range, not final itemized contract BOM.
- Factory handoff and contract/payment are intentionally out of scope for v1.
