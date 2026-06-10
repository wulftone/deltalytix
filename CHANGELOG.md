# Changelog

## Point Deltalytix AI at local vLLM instead of OpenAI

All 16 AI-powered features (trade import, analysis endpoints, chat, journal editor, support bot, date parser, email summaries, newsletter generation, YouTube summaries) now read their model from the `MODEL_NAME` environment variable instead of hardcoding OpenAI model names. Two patterns were converted:

- `openai("gpt-...")` → `openai.chat(process.env.MODEL_NAME || "gpt-...")` (9 files)
- `'openai/gpt-...'` string → `openai.chat(process.env.MODEL_NAME || 'gpt-...')` (7 files)

`openai.chat()` is used (not `openai()`) because vLLM only supports the `/v1/chat/completions` endpoint, not `/v1/responses`.

**Why:** Allow routing all AI through a local vLLM instance (`OPENAI_BASE_URL=http://vllm:8000/v1`) instead of paying for OpenAI API calls.

## Support page: removed model selector, disabled web search

Removed the dropdown that let users switch between GPT-4o and Deepseek R1. The support route now always uses `openai.chat(MODEL_NAME)`. Web search button is disabled (greyed out) but left in the UI — it requires the Vercel AI Gateway (`perplexity/sonar`) which isn't configured.

**Why:** Only one model (vLLM) is in use; the selector was misleading.

## Docker build: added mock Supabase packages and env vars

- Removed `@supabase/supabase-js` and `@supabase/ssr` from `package.json`
- Created `lib/mocks/supabase-js/` and `lib/mocks/supabase-ssr/` as mock packages copied into `node_modules/` during the Docker build
- Added mock env vars to `Dockerfile.bun` (`OPENAI_API_KEY`, `ENCRYPTION_KEY`, `RESEND_API_KEY`, `STRIPE_*`, `DATABASE_URL`, `DIRECT_URL`) so the build doesn't fail on missing secrets
- Added `scripts/generate-routes.ts` and `bunx prisma generate` to the build step
- Added `.env` to `.dockerignore` to prevent the symlink from being followed during build

**Why:** Supabase is a heavy runtime dependency built for managing multiple users — unnecessary for a single-user app.

## Docker config: added vLLM env vars

Added `OPENAI_BASE_URL` and `MODEL_NAME` environment variables to `docker-compose.yml` app service, reading from `${MODEL_NAME:-gpt-4o-mini}` and `${OPENAI_BASE_URL:-}`.

**Why:** Pass the `.env` values into the container at runtime.

## Billing: wrapped Stripe calls in try-catch

Wrapped Stripe API calls in `server/billing.ts` with `try-catch` so the billing page doesn't crash when Stripe is unavailable or using mock credentials. Falls back to an empty invoice list.

**Why:** The mock Stripe keys cause failures; graceful degradation allows the app to function during development.

## Type fixes

- `AvatarImage src` type casts (`as string | undefined`) in 3 files — newer type definitions required explicit narrowing
- `support-form.tsx`: added null check on `data.user` before accessing `user_metadata`
- `send-email.ts`: wrapped `user_metadata` values in `String()` to satisfy stricter types
- `opengraph-image.tsx`: made `getShared` and `Logo` imports dynamic to avoid server-side error

**Why:** TypeScript build failures after dependency updates.
