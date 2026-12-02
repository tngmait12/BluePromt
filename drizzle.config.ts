import { defineConfig } from 'drizzle-kit';

try { process.loadEnvFile('.env.local'); } catch {}
try { process.loadEnvFile('.env'); } catch {}

export default defineConfig({
  schema: './src/infrastructure/db/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    // Migrations MUST use DIRECT_URL (port 5432), not Transaction Pooler (port 6543)
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '',
  },
  strict: true,
  verbose: true,
});
