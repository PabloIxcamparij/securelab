-- Esquema del NÚCLEO de la plataforma (PostgreSQL / Neon).
-- Los laboratorios vulnerables NO usan esta base: cada usuario recibe una base SQLite
-- en memoria con datos ficticios (RNF-01, RNF-03, RN-04).

CREATE TABLE IF NOT EXISTS users (
  id             SERIAL PRIMARY KEY,
  email          VARCHAR(254) NOT NULL UNIQUE,
  display_name   VARCHAR(60)  NOT NULL,
  password_hash  TEXT         NOT NULL,
  role           VARCHAR(20)  NOT NULL DEFAULT 'estudiante'
                 CHECK (role IN ('estudiante', 'docente', 'administrador')),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT email_lowercase CHECK (email = lower(email))
);

/*
Se agrega tabla user para relacionar estudiantes con docentes.
La columna teacher_id es una clave foránea que hace referencia a la tabla users, específicamente al id del docente.
*/

-- Relación entre estudiantes y docentes.
ALTER TABLE users
ADD COLUMN IF NOT EXISTS teacher_id INTEGER
REFERENCES users(id) ON DELETE SET NULL
CHECK (teacher_id IS NULL OR role = 'estudiante');

-- Índice para optimizar las consultas de seguimiento docente.
CREATE INDEX IF NOT EXISTS idx_users_teacher
ON users(teacher_id);

/**/

CREATE TABLE IF NOT EXISTS modules (
  key        VARCHAR(40)  PRIMARY KEY,
  title      VARCHAR(120) NOT NULL,
  owasp_ref  VARCHAR(80)  NOT NULL,
  enabled    BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS module_progress (
  user_id            INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module_key         VARCHAR(40) NOT NULL REFERENCES modules(key) ON DELETE CASCADE,
  vulnerable_run_at  TIMESTAMPTZ,
  secure_run_at      TIMESTAMPTZ,
  compared_at        TIMESTAMPTZ,
  theory_viewed_at   TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  PRIMARY KEY (user_id, module_key)
);

-- Bitácora del sistema protegido (diagrama de componentes y de despliegue).
CREATE TABLE IF NOT EXISTS audit_log (
  id          BIGSERIAL    PRIMARY KEY,
  user_id     INTEGER      REFERENCES users(id) ON DELETE SET NULL,
  action      VARCHAR(60)  NOT NULL,
  detail      JSONB        NOT NULL DEFAULT '{}'::jsonb,
  ip          VARCHAR(64),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_progress_user ON module_progress (user_id);

-- Sesiones individuales y revocación de tokens de autenticación.
CREATE TABLE IF NOT EXISTS sessions (
    id          UUID PRIMARY KEY,
    user_id     INTEGER NOT NULL
                REFERENCES users(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at  TIMESTAMPTZ NOT NULL,
    revoked_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sessions_user
ON sessions (user_id);

CREATE INDEX IF NOT EXISTS idx_sessions_expiration
ON sessions (expires_at);