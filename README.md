# SecureLab — Plataforma educativa de ciberseguridad

Proyecto final de **SC-935 Ingeniería del Software** (Universidad Fidélitas).
Tema 5: *Ciberseguridad en aplicaciones de software*.

Aplicación web que demuestra, en entornos aislados y con datos ficticios, tres vulnerabilidades del
OWASP Top 10:2025 y su corrección:

| Módulo | OWASP | Escenario vulnerable | Control aplicado en modo seguro |
|---|---|---|---|
| Inyección SQL | A05:2025 | Búsqueda que concatena la entrada en el SQL | Consulta parametrizada + validación de longitud + errores genéricos |
| Cross-Site Scripting | A05:2025 | Foro que muestra comentarios sin codificar | Codificación de salida + CSP sin scripts + cookie HttpOnly |
| Control de acceso defectuoso | A01:2025 | API de facturas sin verificar propietario (IDOR) | Verificación de propiedad en el servidor → 403 |

## Arquitectura (sección X del artículo)

```
frontend/  React 19 + TypeScript + Tailwind CSS 4 (Vite)
backend/   Node.js 22 + TypeScript + Express 5 (API REST)
           ├─ núcleo: PostgreSQL (Neon) — usuarios, roles, módulos, progreso, bitácora
           └─ laboratorios: una base SQLite en memoria POR USUARIO, de solo lectura, con datos ficticios
```

Decisiones de seguridad principales:

- Los laboratorios **nunca** tocan PostgreSQL. Cada usuario recibe su propio entorno (`SandboxManager`).
- La página vulnerable de XSS se sirve con la directiva CSP `sandbox` (origen opaco), así que un script
  inyectado no puede leer la cookie de sesión ni llamar a la API.
- Contraseñas con **scrypt** (N=2¹⁵, r=8, p=3) y sal aleatoria; sesión en cookie `HttpOnly; SameSite=Strict`.
- Autorización por rol **en el servidor**; los intentos denegados quedan en la bitácora.
- Límite de intentos de inicio de sesión (5 por 15 min), validación de entradas y encabezados de seguridad.
- Para agregar un módulo nuevo: crear `backend/src/labs/<nombre>.lab.ts` y registrarlo en `labs/index.ts` (RNF-10).

## Requisitos

- Node.js **22.5 o superior** (usa el módulo integrado `node:sqlite`)
- Una base PostgreSQL (Neon gratuito o local). Sin base de datos, el backend arranca en modo demostración.

## Puesta en marcha

```bash
# 1) Backend
cd backend
npm install
cp .env.example .env        # complete DATABASE_URL, SESSION_SECRET y las contraseñas SEED_*
npm run db:migrate          # crea las tablas
npm run db:seed             # crea las cuentas de administrador y docente
npm run dev                 # API en http://localhost:4000

# 2) Frontend (otra terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

**Modo demostración (sin PostgreSQL):** deje `DATABASE_URL` vacío. El backend crea en memoria
`admin@securelab.local`, `docente@securelab.local` y `estudiante@securelab.local` con la clave
`Demo-SecureLab-2026`. Los datos se pierden al reiniciar.

**Producción:** `cd frontend && npm run build`, luego `cd backend && npm run build && NODE_ENV=production npm start`.
El backend sirve `frontend/dist` en el mismo origen. Publíquelo detrás de HTTPS (Render, Railway, etc.):
en producción la cookie lleva `Secure` y se envía `Strict-Transport-Security`.

## Pruebas

```bash
cd backend
npm test                    # unitarias + integración (60 casos)
npm run test:pg             # contra PostgreSQL REAL (8 casos). Use una base de PRUEBAS: borra las tablas
npm run test:load           # RNF-05: 35 usuarios concurrentes (con DATABASE_URL mide contra PostgreSQL)
npm run typecheck

# Extremo a extremo con navegador (15 casos, genera capturas)
npm i -D playwright && npx playwright install chromium firefox webkit
BASE_URL=http://localhost:5173 SHOTS=./capturas node tests/e2e/e2e.mjs
```

| Archivo | Tipo | Casos |
|---|---|---|
| `tests/unit/security.test.ts` | Unitarias: hash, sesiones, validación | 11 |
| `tests/unit/labs.test.ts` | Unitarias: laboratorios y aislamiento | 16 |
| `tests/unit/memoryRepository.test.ts` | Contrato del repositorio | 5 |
| `tests/integration/api.test.ts` | Integración y seguridad HTTP (CP-01 a CP-28) | 28 |
| `tests/pg/pgRepository.test.ts` | Contrato + flujo completo sobre PostgreSQL | 8 |
| `tests/e2e/e2e.mjs` | Funcionales en navegador (E2E-01 a E2E-15) | 15 |
| `tests/load/load.ts` | Carga RNF-05 | 1 escenario, 875 solicitudes |

## Estructura

```
backend/src/
  app.ts                 composición de la API
  server.ts              arranque (PostgreSQL o modo demostración)
  config.ts              variables de entorno
  domain.ts              tipos y contrato del repositorio
  middleware.ts          autenticación, roles, CSRF, errores
  validation.ts          validación de entradas
  security/              scrypt, sesiones, rate limit, encabezados
  db/                    schema.sql, PgRepository, MemoryRepository, migrate, seed
  labs/                  sqli, xss, access, SandboxManager, registro
  routes/                auth, modules + labs, progress + admin
frontend/src/
  api.ts auth.tsx router.tsx App.tsx
  pages/                 Login/Registro, Catálogo, Módulo, Progreso, Seguimiento, Administración
  components/            Layout y componentes de interfaz
```

## Aviso

Los escenarios vulnerables son intencionales y existen solo con fines didácticos. No reutilice el
código marcado con ❌ en aplicaciones reales.
