# Contributing to VibeShare (Listen Together)

Thank you for your interest in contributing to **VibeShare** ([vibestogether.vercel.app](https://vibestogether.vercel.app/))! This guide covers how to set up your local environment, run checks, work on database migrations, and submit pull requests.

---

## Ways to Contribute

- 🐛 **Bug reports:** Open a [Bug Report](../../issues/new?template=bug_report.yml) with reproduction steps, browser/OS details, and screenshots or console logs if relevant.
- ✨ **Feature ideas:** Open a [Feature Request](../../issues/new?template=feature_request.yml) explaining the use case and expected behavior.
- 🎨 **UI & accessibility:** Improve keyboard navigation, screen-reader labels, responsive layouts, or frosted-glass visual polish.
- 🗄️ **Postgres & sync reliability:** Add edge-case tests in `supabase/tests/local/` or refine RPCs, RLS policies, and playback sync.
- 📖 **Documentation:** Improve setup guides, architecture explanations, or comments.

---

## Local Development Setup

### Prerequisites

- **Node.js** 20+ and **npm**
- **Optional (for full-stack testing):** A free [Supabase](https://supabase.com/) project
- **Optional (for local DB tests):** PostgreSQL 15+ CLI tools (`initdb`, `pg_ctl`, `psql`) on your `PATH`

### 1. Fork & Clone

```bash
git clone https://github.com/<your-username>/Listen_Together.git
cd Listen_Together
npm install
```

### 2. Run the Frontend

For UI-only work (runs with a `"Backend not connected"` banner):

```bash
npm run dev
```

For full-stack local testing with your own Supabase project:

```bash
cp .env.example .env.local
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

See the [Supabase Setup](./README.md#%EF%B8%8F-supabase-setup) section in `README.md` for enabling anonymous auth and applying migrations.

---

## Working on Database Migrations

All backend logic lives in `supabase/migrations/`:

1. Follow the existing timestamped naming convention (e.g. `YYYYMMDDHHMMSS_description.sql`).
2. Keep migrations idempotent where practical and never grant direct table write access to `anon` or `authenticated` outside RLS-guarded chat inserts.
3. Regenerate the bundled `supabase/setup.sql` file whenever migrations change:
   ```bash
   npm run db:bundle
   ```
4. Add or update behavior tests under `supabase/tests/local/` and run the local Postgres suite:
   ```bash
   npm run test:db
   ```

---

## Code Quality & Checks

Before opening a pull request, please verify that all checks pass:

```bash
npm run typecheck
npm run lint
npm run build
```

If you touched anything in `supabase/`, also run:

```bash
npm run db:bundle
npm run test:db
```

### Project Conventions

- **TypeScript & React:** React 19 functional components, strict TypeScript (`tsc -b`), Zustand for client stores, shadcn/ui + Radix primitives in `src/components/ui/`.
- **Styling:** Tailwind CSS v4 with semantic tokens defined in `src/styles/globals.css`.
- **YouTube Policy:** Never overlay UI elements on top of the YouTube video frame, and keep the player visible (`>= 200 px` height) while playing.
- **Security:** Never place secrets or service-role keys in frontend code or `VITE_*` variables.
- **AI Assistants:** If you use an AI coding agent, have it read [`AGENTS.md`](./AGENTS.md) first.

---

## Pull Request Process

1. Create a descriptive branch from `main` (e.g., `fix/queue-reorder-focus` or `feat/room-share-toast`).
2. Keep commits focused and clear.
3. Fill out the [Pull Request Template](./.github/PULL_REQUEST_TEMPLATE.md), noting which checks you ran (`typecheck`, `lint`, `build`, `test:db`).
4. Ensure CI passes on your PR.

---

## Community Standards

Please note that this project follows our [Code of Conduct](./CODE_OF_CONDUCT.md). By participating, you agree to uphold a welcoming and respectful community.
