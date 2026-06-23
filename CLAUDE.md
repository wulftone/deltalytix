# CLAUDE.md — Deltalytix Architecture

## Self-Hosted (No Supabase)

**Supabase is fully mocked.** The codebase imports `@supabase/supabase-js` and `@supabase/ssr` but these resolve to mock libraries, not the real packages.

### How the mocks work
- `lib/mocks/supabase-js/` — drops in as `@supabase/supabase-js`. All auth methods return a hardcoded mock user/session. All table queries return `{ data: [], error: null }`. Storage returns mock URLs.
- `lib/mocks/supabase-ssr/` — drops in as `@supabase/ssr`. Same mock behavior.
- `Dockerfile.bun` copies these mocks into `node_modules/@supabase/` during the build (lines 28-29). The real Supabase packages are **never installed**.
- `lib/supabase.ts` calls `createBrowserClient()` which resolves to the mock.

### Data layer
- **PostgreSQL 16** container (`deltalytix-postgres`) via `docker-compose.yml`
- **Prisma ORM** for all database operations
- `docker-compose.yml` runs a `migrate` service that does `prisma migrate deploy`
- All data types are Prisma types (`PrismaTrade`, `PrismaAccount`, etc.)

### AI layer
- **vLLM** running locally, addressed via `OPENAI_BASE_URL=http://vllm:8000/v1`
- `MODEL_NAME` env var selects which model (e.g., `Lorbus/Qwen3.6-27B-int4-AutoRound`)
- Multiple quantized models available (see commented alternatives in `.env`)

### Key files
| File | Purpose |
|------|---------|
| `docker-compose.yml` | PostgreSQL, Prisma migrations, app container |
| `Dockerfile.bun` | Build pipeline — copies mock Supabase into node_modules |
| `lib/mocks/supabase-js/` | Mock browser client |
| `lib/mocks/supabase-ssr/` | Mock SSR client |
| `lib/supabase.ts` | Factory — resolves to mock at runtime |
| `.env` | Real runtime config (no Supabase creds) |
| `context/data-provider.tsx` | Main data layer — uses Prisma types, calls mock supabase.auth.getUser() |

## Testing

- **Write unit tests**: Always write unit tests to verify functionality. This is especially important when fixing bugs — write a test that reproduces the bug before fixing it, and verify the test passes after the fix.
