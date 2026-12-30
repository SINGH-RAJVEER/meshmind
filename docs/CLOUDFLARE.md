# Cloudflare setup

Pages serves the SolidJS build. A Pages Function forwards only `/api/*` through the private `API` service binding to `meshmind-api`. The browser uses one origin for cookies, passkeys, uploads and streamed chat. The Worker shares the Bun API's PostgreSQL schema and chat handlers. It connects directly to a separate PostgreSQL server over TLS, except for local testing on `localhost` or `127.0.0.1`.

## Email on Workers Paid

MeshMind uses [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/platform/pricing/) through the Worker's `EMAIL` binding. Workers Paid allows new users to receive a sign-in code without first registering their address with Cloudflare. Each user must verify their inbox before signing in. Passkey sign-ins send no email.

The account shares an allowance of 3,000 outgoing messages per billing month. Cloudflare charges $0.35 per additional 1,000. Accepted messages count even if they bounce. Sends to destinations verified with Cloudflare are free. The [sign-in rate limits](AUTHENTICATION.md) slow repeated requests but do not cap total account spend.

[Workers and Pages Functions usage](https://developers.cloudflare.com/workers/platform/pricing/) is billed separately from email. The Worker still selects `openrouter/free`, disables paid model overrides and defaults to PostgreSQL keyword retrieval. PostgreSQL and OpenRouter have their own usage limits.

## Run locally

Use Bun 1.5, Node 24 for Wrangler, and PostgreSQL 18 with pgvector. From the repository root run `bun install --frozen-lockfile`. Start a separate local PostgreSQL instance or use the project database. Set `DATABASE_URL` in the migration process to the intended database. The migration command falls back to the existing `POSTGRES_*` settings when that variable is absent.

```bash
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/meshmind bun run --filter @meshmind/database db:migrate
```

Create an ignored `apps/api/.dev.vars` file. Use a random secret of at least 32 characters. Keep the Cloudflare management token out of the application and all browser variables.

```dotenv
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/meshmind
BETTER_AUTH_SECRET=
EMAIL_FROM=login@example.invalid
OPENROUTER_API_KEY=
```

Start each command from the root in its own terminal.

```bash
cd apps/api && bunx wrangler dev --local --port 8787
```

```bash
cd apps/web && bun run build:pages && bunx wrangler pages dev --port 8788
```

Open [MeshMind locally](http://localhost:8788/login). Use the exact hostname in `FRONTEND_URL`. Wrangler prints a path to the simulated message after **Send code**. Enter those six digits in MeshMind, open **Passkeys** in the sidebar, name a passkey and add it. Sign out and choose **Sign in with a passkey**. Removing the credential from MeshMind revokes its use here. Your device may still list it.

The local Worker uses the email simulator. Chat contacts OpenRouter when configured. To exercise OTP verification and session expiry on logout without sending email, set `MESHMIND_TEST_DATABASE_URL` to a disposable migrated database and run `bun test`. The integration test creates test auth records. Other tests run without that variable.

## Production on Pages

The stable [MeshMind sign-in page](https://meshmind-6z2.pages.dev/login) uses the Pages-assigned hostname. The production Worker configuration in `apps/api/wrangler.jsonc` pins `FRONTEND_URL` to that origin for cookies and passkeys. Open the stable address for sign-in. Preview and localhost credentials are scoped separately.

The private Worker `meshmind-api` connects to an external Neon PostgreSQL 18 database with pgvector. Migrations through `0005_verification_text` are applied. The Worker stores `DATABASE_URL`, `BETTER_AUTH_SECRET` and `OPENROUTER_API_KEY` as production secrets. [API health](https://meshmind-6z2.pages.dev/api/health) checks database connectivity, the passkey and rate limit tables, and pgvector.

Email delivery is pending. To enable it, configure a [sending domain](https://developers.cloudflare.com/email-service/configuration/domains/) with Cloudflare Email Sending and set `EMAIL_FROM` to an authorized address under **Workers & Pages → meshmind-api → Settings → Variables and Secrets**. The Pages hostname stays the same. New users need an email code to sign in before they can register a passkey.

When replacing the database, apply the migrations above to the new database before changing the production `DATABASE_URL` secret. The database must accept TLS connections from Workers and support the vector extension and `halfvec`. Confirm that API health returns HTTP 200 after updating the secret.

## Continuous delivery

[Check and deploy](https://github.com/SINGH-RAJVEER/meshmind/actions/workflows/ci.yml) runs on pull requests to `main`, pushes to `main` and manual runs. It installs the locked workspace, checks formatting, lint and types, migrates a fresh PostgreSQL 18 service with pgvector, exercises sign-in with a simulated mailbox, and builds the Bun API, Worker, Pages frontend and proxy.

After checks pass, the current tip of `main` can deploy through GitHub's `production` environment. Pull requests run checks only. Deployments run one at a time. The workflow publishes the private Worker first, then Pages, and verifies the deployed login HTML and database health. If a deployment fails after the Worker changes, check both services before retrying. To roll back a release, revert the change on `main` and let the workflow publish the revert.

The environment allows only the `main` branch. Store `CLOUDFLARE_ACCOUNT_ID` and a dedicated `CLOUDFLARE_API_TOKEN` with Workers Scripts Write and Pages Write for the deployment account in its secrets. The publish step alone receives these credentials. The database and application secrets stay on the Worker.

For schema changes, apply backward-compatible migrations to Neon before deployment. Verify the last applied entry in `drizzle.__drizzle_migrations` against the repository journal, then set the `production` environment variable `PRODUCTION_MIGRATION` to the matching tag, currently `0005_verification_text`. This is a manual record. The workflow checks it against the latest journal entry and blocks a mismatch. Re-run the workflow on `main` after updating the variable.

## Manual redeploy

From `apps/api`, run `bunx wrangler deploy --env production` to update the Worker. Add `--dry-run` to check the bundle locally. The top-level variables target local development. Always select the production environment for the live Worker.

From `apps/web`, run `bun run build:pages` followed by `bunx wrangler pages deploy dist --project-name meshmind --branch main`. The service binding in `apps/web/wrangler.jsonc` forwards API calls to the private Worker. Updating Worker secrets does not require rebuilding Pages.
