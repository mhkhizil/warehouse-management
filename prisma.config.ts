import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Fallback keeps `prisma generate` working in environments without a .env file
// (e.g. CI installs / `npm install` postinstall). Real commands still use the
// DATABASE_URL provided by the environment.
const databaseUrl =
  process.env.DATABASE_URL ??
  'postgresql://prisma:prisma@localhost:5432/prisma?schema=public';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: databaseUrl,
  },
});
