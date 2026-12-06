// Punto de entrada. Con DATABASE_URL usa PostgreSQL; sin ella arranca en modo demostración
// con repositorio en memoria (útil para revisar la interfaz sin base de datos).
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { MemoryRepository } from './db/memoryRepository.js';
import { PgRepository } from './db/pgRepository.js';
import { hashPassword } from './security/password.js';
import type { Repository } from './domain.js';

const config = loadConfig();
let repo: Repository;

if (config.databaseUrl) {
  repo = PgRepository.fromUrl(config.databaseUrl);
  console.log('[securelab] Usando PostgreSQL');
} else {
  if (config.env === 'production') throw new Error('DATABASE_URL es obligatorio en producción');
  const mem = new MemoryRepository();
  const demoPwd = 'Demo-SecureLab-2026';
  for (const [email, name, role] of [
    ['admin@securelab.local', 'Administrador Demo', 'administrador'],
    ['docente@securelab.local', 'Docente Demo', 'docente'],
    ['estudiante@securelab.local', 'Estudiante Demo', 'estudiante'],
  ] as const) {
    await mem.createUser({ email, displayName: name, role, passwordHash: await hashPassword(demoPwd, config.scryptN) });
  }
  repo = mem;
  console.log(`[securelab] Modo demostración en memoria. Cuentas: admin@ / docente@ / estudiante@securelab.local — clave: ${demoPwd}`);
}

const { app } = await createApp({ repo, config, frontendDist: process.env.FRONTEND_DIST ?? '../frontend/dist' });
app.listen(config.port, () => console.log(`[securelab] API escuchando en http://localhost:${config.port}`));
