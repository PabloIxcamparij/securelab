// Aplica el esquema del núcleo: npm run db:migrate
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadConfig } from '../config.js';

const config = loadConfig();
if (!config.databaseUrl) throw new Error('Configure DATABASE_URL en .env');
const sql = readFileSync(fileURLToPath(new URL('./schema.sql', import.meta.url)), 'utf8');
const client = new pg.Client({ connectionString: config.databaseUrl });
await client.connect();
await client.query(sql);
await client.end();
console.log('Esquema aplicado correctamente.');
