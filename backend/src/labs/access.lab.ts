// Laboratorio de Control de Acceso Defectuoso (OWASP A01:2025). RF-06, CU-06.
// Simula una API de facturas donde el usuario ficticio "ana" cambia el identificador de la URL
// (IDOR). Los datos son ficticios y viven solo en el sandbox del estudiante.
import type { LabDefinition, LabMode, LabRunResult } from './types.js';

interface Invoice {
  id: number;
  ownerId: number;
  owner: string;
  title: string;
  amount: number;
}

interface AccessState {
  actingUser: { id: number; username: string; role: 'cliente' };
  invoices: Invoice[];
}

const VULNERABLE_CODE = `// Vulnerable: confía en el id de la URL y no verifica al propietario
app.get('/api/facturas/:id', requireLogin, (req, res) => {
  const factura = facturas.find(f => f.id === Number(req.params.id));
  if (!factura) return res.status(404).json({ error: 'No existe' });
  res.json(factura);
});`;

const SECURE_CODE = `// Seguro: el servidor compara el usuario autenticado con el propietario
app.get('/api/facturas/:id', requireLogin, (req, res) => {
  const factura = facturas.find(f => f.id === Number(req.params.id));
  if (!factura) return res.status(404).json({ error: 'No existe' });
  const esDueno = factura.ownerId === req.user.id;
  const esAdmin = req.user.role === 'admin';
  if (!esDueno && !esAdmin) {
    bitacora.registrar('acceso_denegado', req.user.id, factura.id);
    return res.status(403).json({ error: 'Acceso denegado' });
  }
  res.json(factura);
});`;

export const accessLab: LabDefinition<AccessState> = {
  key: 'access',
  title: 'Control de acceso defectuoso',
  owasp: { id: 'A01:2025', name: 'Broken Access Control', url: 'https://owasp.org/Top10/2025/' },
  summary: 'Una API de facturas devuelve cualquier factura si se cambia el número en la URL.',
  theory: {
    description:
      'El control de acceso defectuoso ocurre cuando la aplicación no verifica, en el servidor, que el usuario autenticado tenga permiso sobre el recurso solicitado. Un caso típico es la referencia directa insegura a objetos (IDOR): basta con modificar un identificador en la URL para ver datos ajenos. Es la categoría número uno del OWASP Top 10:2025.',
    impact: [
      'Exposición de datos personales o financieros de otros usuarios.',
      'Modificación o eliminación de recursos ajenos.',
      'Escalada de privilegios hacia funciones administrativas.',
    ],
    prevention: [
      'Denegar por defecto y verificar propiedad y rol en cada petición, en el servidor.',
      'No basarse en controles visuales (ocultar botones no protege la API).',
      'Registrar en la bitácora los accesos denegados y alertar ante patrones repetidos.',
      'Usar identificadores no secuenciales como medida complementaria, nunca como única defensa.',
    ],
  },
  code: { language: 'javascript', vulnerable: VULNERABLE_CODE, secure: SECURE_CODE },
  input: {
    label: 'Número de factura (GET /api/facturas/:id)',
    placeholder: 'Ej.: 1',
    samples: [
      { label: 'Factura propia', value: '1', description: 'Ana consulta su propia factura.' },
      { label: 'Factura de otro cliente', value: '4', description: 'Ana cambia el id a una factura de Carlos.' },
      { label: 'Documento administrativo', value: '6', description: 'Intento de leer un recurso confidencial.' },
      { label: 'Id inexistente', value: '99', description: 'Recurso que no existe.' },
    ],
  },

  createState() {
    return {
      actingUser: { id: 101, username: 'ana.ficticia', role: 'cliente' },
      invoices: [
        { id: 1, ownerId: 101, owner: 'ana.ficticia', title: 'Factura FAC-1001 — Teclado', amount: 45.0 },
        { id: 2, ownerId: 101, owner: 'ana.ficticia', title: 'Factura FAC-1002 — Mouse', amount: 19.9 },
        { id: 3, ownerId: 101, owner: 'ana.ficticia', title: 'Factura FAC-1003 — Monitor', amount: 139.0 },
        { id: 4, ownerId: 102, owner: 'carlos.ficticio', title: 'Factura FAC-2001 — Laptop', amount: 520.0 },
        { id: 5, ownerId: 102, owner: 'carlos.ficticio', title: 'Factura FAC-2002 — Garantía extendida', amount: 80.0 },
        { id: 6, ownerId: 900, owner: 'admin.ficticio', title: 'Planilla salarial (confidencial)', amount: 98000.0 },
      ],
    };
  },

  snapshot(state) {
    return {
      actingUser: state.actingUser,
      ownInvoiceIds: state.invoices.filter((i) => i.ownerId === state.actingUser.id).map((i) => i.id),
    };
  },

  run(state, mode: LabMode, input: string): LabRunResult {
    
    // Formato invalido: no es un número entero de 1 a 6 dígitos
    const operation = `GET /api/facturas/${input}  (usuario autenticado: ${state.actingUser.username})`;    
    if (!/^\d{1,6}$/.test(input.trim())) {
      return {
        mode,
        countsForProgress: false,
        exploited: false,
        blocked: true,
        httpStatus: 400,
        operation,
        summary: 'El identificador debe ser un número entero.' };
    }

    // Factura inexistente: no hay ninguna con ese id
    const id = Number(input.trim());
    const invoice = state.invoices.find((i) => i.id === id);
    if (!invoice) {
      return {
        mode,
        countsForProgress: true,
        exploited: false,
        blocked: false,
        httpStatus: 404,
        operation,
        summary: 'El recurso solicitado no existe.' };
    }
    
    // Consulta legítima: la factura pertenece al usuario autenticado o es un administrador
    const isOwner = invoice.ownerId === state.actingUser.id;
    if (mode === 'vulnerable' || isOwner) {
      return {
        mode,
        countsForProgress: true,
        exploited: !isOwner,
        blocked: false,
        httpStatus: 200,
        operation,
        data: invoice,
        summary: isOwner
          ? 'Acceso legítimo: la factura pertenece al usuario autenticado.'
          : `Acceso indebido: se entregó una factura de "${invoice.owner}" sin verificar al propietario.`,
      };
    }

    // Acceso denegado: el usuario autenticado no es el propietario ni un administrador
    return {
      mode,
      countsForProgress: true,
      exploited: false,
      blocked: true,
      httpStatus: 403,
      operation,
      data: { error: 'Acceso denegado' },
      summary: 'El servidor comparó el propietario con el usuario autenticado y negó el acceso (403).',
    };
  },
};
