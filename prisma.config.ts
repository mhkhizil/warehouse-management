import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// The Prisma CLI (migrate/studio/db push) connects with this URL.
//
// Hosted Postgres behind a connection pooler (Supabase, Neon, PgBouncer):
// keep the *pooled* URL in DATABASE_URL for the application runtime and put the
// *direct* URL in DIRECT_URL — migrations cannot run through a transaction pooler.
//
// The placeholder fallback keeps `prisma generate` working in environments
// without any .env file (CI installs, `npm install` postinstall, Docker build).
const cliDatabaseUrl =
  process.env.DIRECT_URL ||
  process.env.DATABASE_URL ||
  'postgresql://prisma:prisma@localhost:5432/prisma?schema=public';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: cliDatabaseUrl,
  },
});
