// Laboratorio de Inyección SQL (OWASP A05:2025 — Injection). RF-04, CU-04.
// Cada usuario recibe una base SQLite EN MEMORIA, de solo lectura y con datos ficticios.
// La consulta vulnerable jamás se ejecuta contra PostgreSQL (núcleo de la plataforma).
import { DatabaseSync } from 'node:sqlite';
import type { LabDefinition, LabMode, LabRunResult } from './types.js';

interface SqliState {
  db: DatabaseSync;
  visibleRows: Set<string>;
}

// Semilla de la base de datos ficticia,
// con productos visibles y ocultos.

const SEED = `
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, price REAL, visible INTEGER);
INSERT INTO products VALUES
  (1, 'Teclado mecánico', 'Periféricos', 45.0, 1),
  (2, 'Mouse inalámbrico', 'Periféricos', 19.9, 1),
  (3, 'Monitor 24 pulgadas', 'Pantallas', 139.0, 1),
  (4, 'Laptop de estudiante', 'Equipos', 520.0, 1),
  (5, 'Prototipo interno (no publicado)', 'Confidencial', 0.0, 0),
  (6, 'Lista de precios de proveedores', 'Confidencial', 0.0, 0);
CREATE TABLE lab_users (id INTEGER PRIMARY KEY, username TEXT, password TEXT, role TEXT);
INSERT INTO lab_users VALUES
  (1, 'admin.ficticio', 'Ficticio#Admin2026', 'admin'),
  (2, 'laura.ficticia', 'Ficticio#Laura01', 'cliente'),
  (3, 'pedro.ficticio', 'Ficticio#Pedro77', 'cliente');
`;

const VULNERABLE_CODE = `// Vulnerable: la entrada se concatena dentro del texto SQL
app.get('/productos', (req, res) => {
  const q = req.query.buscar;
  const sql = "SELECT id, name, category, price FROM products " +
              "WHERE visible = 1 AND name LIKE '%" + q + "%'";
  res.json(db.prepare(sql).all());
});`;

const SECURE_CODE = `// Seguro: consulta parametrizada + validación de longitud
app.get('/productos', (req, res) => {
  const q = String(req.query.buscar ?? '');
  if (q.length > 60) return res.status(400).json({ error: 'Búsqueda demasiado larga' });
  const term = '%' + q.replace(/[\\\\%_]/g, (c) => '\\\\' + c) + '%';
  const sql = "SELECT id, name, category, price FROM products " +
              "WHERE visible = 1 AND name LIKE ? ESCAPE '\\\\'";
  res.json(db.prepare(sql).all(term));   // el valor viaja separado del código SQL
});`;

// Convierte el resultado de la consulta a un array de objetos planos

const plain = (rows: unknown[]) => rows.map((r) => ({ ...(r as Record<string, unknown>) }));


export const sqliLab: LabDefinition<SqliState> = {
  key: 'sqli',
  title: 'Inyección SQL',
  owasp: { id: 'A05:2025', name: 'Injection', url: 'https://owasp.org/Top10/2025/' },
  summary: 'Un buscador de productos concatena la entrada del usuario dentro de la consulta SQL.',
  theory: {
    description:
      'La inyección SQL ocurre cuando datos no confiables se incorporan al texto de una consulta. El motor de base de datos no puede distinguir entre el código escrito por el programador y el texto aportado por el atacante, de modo que este último puede cambiar la lógica de la consulta.',
    impact: [
      'Lectura de registros ocultos o de otras tablas (por ejemplo, credenciales).',
      'Omisión de filtros de negocio y de autenticación (tautologías como OR 1=1).',
      'Divulgación de la estructura de la base mediante mensajes de error detallados.',
      'En motores que lo permiten, modificación o borrado de datos.',
    ],
    prevention: [
      'Consultas parametrizadas o sentencias preparadas en todos los accesos a datos.',
      'Validación de entradas por lista de permitidos y límites de longitud.',
      'Mensajes de error genéricos hacia el cliente; el detalle solo en la bitácora.',
      'Cuenta de base de datos con mínimo privilegio.',
    ],
  },
  code: { language: 'javascript', vulnerable: VULNERABLE_CODE, secure: SECURE_CODE },
  input: {
    label: 'Buscar producto',
    placeholder: 'Ej.: teclado',
    samples: [
      { label: 'Búsqueda legítima', value: 'mouse', description: 'Uso normal del buscador.' },
      { label: 'Tautología', value: "' OR 1=1 --", description: 'Anula el filtro visible = 1 y muestra productos ocultos.' },
      {
        label: 'UNION (extraer usuarios)',
        value: "' UNION SELECT id, username, password, role FROM lab_users --",
        description: 'Combina el resultado con la tabla de usuarios ficticios.',
      },
      { label: 'Error de sintaxis', value: "'", description: 'Provoca un error que revela detalles de la consulta.' },
    ],
  },

  createState() {
    const db = new DatabaseSync(':memory:');
    db.exec(SEED);
    const visibleRows = new Set(
      plain(db.prepare('SELECT id, name, category, price FROM products WHERE visible = 1').all()).map((r) => JSON.stringify(r)),
    );
    db.exec('PRAGMA query_only = 1'); // el laboratorio es de solo lectura
    return { db, visibleRows };
  },

  disposeState(state) {
    state.db.close();
  },

  /**
   * Simula la ejecución de la consulta SQL vulnerable o segura,
   * según el modo del laboratorio.
   * @param state Estado del laboratorio.
   * @param mode Modo del laboratorio.
   * @param input Entrada del usuario.
   * @returns Resultado de la ejecución.
   */

  run(state, mode: LabMode, input: string): LabRunResult {
    if (mode === 'vulnerable') {
      const sql = `SELECT id, name, category, price FROM products WHERE visible = 1 AND name LIKE '%${input}%'`;
      try {
        const rows = plain(state.db.prepare(sql).all());
        const leaked = rows.filter((r) => !state.visibleRows.has(JSON.stringify(r)));
        return {
          mode,
          countsForProgress: true,
          exploited: leaked.length > 0,
          blocked: false,
          httpStatus: 200,
          operation: sql,
          rows,
          summary:
            leaked.length > 0
              ? `La entrada alteró la consulta: se devolvieron ${leaked.length} registro(s) que el usuario no debía ver.`
              : `Consulta ejecutada: ${rows.length} resultado(s).`,
        };
      } catch (err) {

        const message = (err as Error).message;

        const expectedSqlError =
          /syntax error|unrecognized token|incomplete input|no such table|no such column/i
            .test(message);

        return {
          mode,
          countsForProgress: expectedSqlError,
          exploited: expectedSqlError,
          blocked: false,
          httpStatus: 500,
          operation: sql,
          rows: [],
          error: message,
          summary: expectedSqlError
            ? 'El servidor expuso el error interno de la base de datos.'
            : 'La simulación no pudo ejecutarse correctamente.',
        };
      }
    }

    // Modo seguro
    if (input.length > 60) {
      return {
        mode,
        countsForProgress: false,
        exploited: false,
        blocked: true,
        httpStatus: 400,
        rows: [],
        summary: 'Entrada rechazada por validación: supera 60 caracteres.'
      };
    }

    const sql = "SELECT id, name, category, price FROM products WHERE visible = 1 AND name LIKE ? ESCAPE '\\'";
    const term = `%${input.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
    const rows = plain(state.db.prepare(sql).all(term));
    const leaked = rows.filter((r) => !state.visibleRows.has(JSON.stringify(r)));
    const suspicious = /'|--|\bunion\b|\bor\b\s+\d/i.test(input);
    
    return {
      mode,
      countsForProgress: leaked.length === 0,
      exploited: leaked.length > 0,
      blocked: suspicious && leaked.length === 0,
      httpStatus: 200,
      operation: `${sql}\n-- parámetro $1 = ${JSON.stringify(term)}`,
      rows,
      summary: suspicious
        ? `La entrada se trató como texto literal: ${rows.length} resultado(s), sin registros ocultos.`
        : `Consulta parametrizada ejecutada: ${rows.length} resultado(s).`,
    };
  },
};
