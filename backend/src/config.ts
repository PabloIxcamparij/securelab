// Configuración centralizada. Las credenciales llegan solo por variables de entorno
// (nunca se escriben en el código fuente), según lo definido en la sección XI del artículo.
import { existsSync, readFileSync } from 'node:fs';

function loadDotEnv(path = '.env'): void {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
loadDotEnv();

export interface AppConfig {
  env: 'development' | 'production' | 'test';
  port: number;
  databaseUrl?: string;
  sessionSecret: string;
  sessionTtlMinutes: number;
  appOrigin: string;
  /** Costo de scrypt (N). Solo se reduce en pruebas automatizadas. */
  scryptN: number;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const env = (process.env.NODE_ENV as AppConfig['env']) ?? 'development';
  const cfg: AppConfig = {
    env,
    port: Number(process.env.PORT ?? 4000),
    databaseUrl: process.env.DATABASE_URL,
    sessionSecret: process.env.SESSION_SECRET ?? '',
    sessionTtlMinutes: Number(process.env.SESSION_TTL_MINUTES ?? 120),
    appOrigin: process.env.APP_ORIGIN ?? 'http://localhost:5173',
    scryptN: Number(process.env.SCRYPT_N ?? 2 ** 15),
    ...overrides,
  };
  if (cfg.sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET debe tener al menos 32 caracteres (configúrelo en .env)');
  }
  return cfg;
}
