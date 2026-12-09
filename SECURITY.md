# Security

## Threat model (5 lines)

1. **Key handling:** `GEMINI_API_KEY` lives only in server env vars (Vercel, encrypted). It is read in `src/lib/gemini.ts` (a `server-only` module), sent in the `x-goog-api-key` header (never the URL), and never returned to the browser (`tests/api.test.ts`, `tests/gemini.test.ts`).
2. **Rate limiting:** per-IP sliding window (10 plans / 10 min with a live key) in `src/lib/server/run-stream.ts`, plus a 10-minute dedupe cache so repeated identical requests do not spend quota.
3. **Input validation:** every API body is size-capped (64 KB) and parsed with Zod (`src/lib/schema.ts`): types, ranges, enums, string lengths, past/far-future dates. Invalid input gets a 400 and never reaches Gemini.
4. **Output sanitisation:** model output is never trusted. It goes through Gemini structured output (`responseSchema`), then `normalize*` functions, then deterministic code checks and repair (`src/lib/checks.ts`). React escapes all text; there is no `dangerouslySetInnerHTML` for user or model content.
5. **Headers:** strict CSP (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, no `X-Powered-By` (`next.config.ts`). Verified on the live deployment.

## Other measures

- No secrets in the repo or its git history (scanned for API-key patterns before each release). `.env*` is git-ignored; `.env.example` holds names only.
- Prompt injection: client notes are wrapped in a delimited block with quotes escaped; agents can only return schema-shaped JSON, and code checks enforce the hard rules regardless of what the model says.
- Plans are stored in the user's own browser (localStorage). Share links carry the plan in the URL fragment (`#…`), which browsers never send to the server.
- Dependencies: `npm audit` reports 0 vulnerabilities; CI runs lint, typecheck, tests and build on every push.

## Reporting a vulnerability

Please open a private security advisory on GitHub (Security → Report a vulnerability) rather than a public issue.
