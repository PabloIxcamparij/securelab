// Laboratorio de Cross-Site Scripting almacenado (OWASP A05:2025). RF-05, CU-05.
// El HTML resultante se sirve desde /api/labs/xss/page con la directiva CSP "sandbox":
// el navegador lo ejecuta en un origen opaco, sin acceso a la cookie de sesión ni a la API.
import type { LabDefinition, LabMode, LabRunResult } from './types.js';

interface Comment {
  id: number;
  author: string;
  text: string;
}

interface XssScenario {
  comments: Comment[];
  nextId: number;
}

interface XssState {
  vulnerable: XssScenario;
  secure: XssScenario;
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"'`=/]/g, (c) => `&#${c.charCodeAt(0)};`);
}

// Detecta HTML activo en el marcado emitido. "javascript:" solo cuenta dentro de un atributo
// (href/src/action): como texto codificado es inofensivo.
const ACTIVE_CONTENT =
  /<\s*script|<[^>]+\son[a-z]+\s*=|<[^>]+(?:href|src|action|formaction)\s*=\s*["']?\s*javascript\s*:|<\s*iframe|<\s*object|<\s*embed|srcdoc\s*=/i;

const VULNERABLE_CODE = `// Vulnerable: el comentario se inserta en el HTML sin codificar
function renderComments(comments) {
  return comments
    .map(c => '<li><b>' + c.author + '</b>: ' + c.text + '</li>')
    .join('');
}`;

const SECURE_CODE = `// Seguro: codificación de salida según el contexto HTML
const escapeHtml = s => s.replace(/[&<>"'\`=/]/g, c => '&#' + c.charCodeAt(0) + ';');

function renderComments(comments) {
  return comments
    .map(c => '<li><b>' + escapeHtml(c.author) + '</b>: ' + escapeHtml(c.text) + '</li>')
    .join('');
}
// + Content-Security-Policy que prohíbe scripts en línea
// + cookie de sesión HttpOnly (no legible desde JavaScript)`;

// Renderiza la lista de comentarios como HTML, codificando o no según el modo del laboratorio.

export function renderComments(comments: Comment[], mode: LabMode): string {
  const enc = mode === 'secure' ? escapeHtml : (s: string) => s;
  return comments.map((c) => `<li><b>${enc(c.author)}</b>: ${enc(c.text)}</li>`).join('\n');
}

// Renderiza la página completa del foro de comentarios, con la lista de comentarios y el modo del laboratorio.
export function renderPage(state: XssState, mode: LabMode): string {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Foro ficticio</title>
<style>
  body{font-family:system-ui,sans-serif;margin:0;padding:16px;background:#f8fafc;color:#0f172a;font-size:14px}
  h1{font-size:15px;margin:0 0 8px} ul{padding-left:18px;margin:0} li{margin:6px 0}
  .tag{display:inline-block;font-size:11px;padding:2px 6px;border-radius:4px;margin-bottom:8px;
       background:${mode === 'secure' ? '#dcfce7;color:#166534' : '#fee2e2;color:#991b1b'}}
</style></head>
<body><span class="tag">Modo ${mode === 'secure' ? 'seguro' : 'vulnerable'}</span>
<h1>Comentarios del producto (datos ficticios)</h1>
<ul>
${renderComments(state[mode].comments, mode)}
</ul></body></html>`;
}

function createScenario(): XssScenario {
  return {
    nextId: 3,
    comments: [
      {
        id: 1,
        author: 'laura.ficticia',
        text: 'Llegó en dos días, todo bien.',
      },
      {
        id: 2,
        author: 'pedro.ficticio',
        text: 'Buena relación calidad-precio.',
      },
    ],
  };
}

/**
 * Simula un laboratorio de Cross-Site Scripting almacenado (XSS) con comentarios de usuarios.
 * @param state Estado del laboratorio.
 * @param mode Modo del laboratorio.
 * @param input Entrada del usuario.
 * @returns Resultado de la ejecución.
 */

export const xssLab: LabDefinition<XssState> = {
  key: 'xss',
  title: 'Cross-Site Scripting (XSS)',
  owasp: { id: 'A05:2025', name: 'Injection (Cross-Site Scripting)', url: 'https://owasp.org/Top10/2025/' },
  summary: 'Un foro de comentarios muestra lo que escriben los usuarios sin codificarlo.',
  theory: {
    description:
      'El XSS aparece cuando la aplicación incluye datos del usuario en una página sin codificarlos según el contexto. El navegador de la víctima interpreta ese contenido como código y lo ejecuta con los privilegios del sitio. En el XSS almacenado, el script queda guardado y afecta a cada persona que visita la página.',
    impact: [
      'Robo de sesiones cuando las cookies son accesibles desde JavaScript.',
      'Acciones en nombre de la víctima (cambiar datos, enviar mensajes).',
      'Desfiguración del sitio y suplantación de formularios (phishing).',
      'Distribución de código malicioso a todos los visitantes.',
    ],
    prevention: [
      'Codificar la salida según el contexto (HTML, atributo, URL, JavaScript).',
      'Usar plantillas o frameworks que escapen por defecto (React lo hace con {texto}).',
      'Content Security Policy que bloquee scripts en línea.',
      'Cookies de sesión HttpOnly, Secure y SameSite.',
      'Validar longitud y formato de las entradas.',
    ],
  },
  code: { language: 'javascript', vulnerable: VULNERABLE_CODE, secure: SECURE_CODE },
  input: {
    label: 'Escribir comentario',
    placeholder: 'Ej.: ¡Excelente producto!',
    samples: [
      { label: 'Comentario legítimo', value: '¡Muy buen teclado, lo recomiendo!', description: 'Uso normal del foro.' },
      { label: 'Script clásico', value: "<script>alert('XSS')</script>", description: 'Ejecuta código al cargar la página.' },
      {
        label: 'Atributo de evento',
        value: `<img src="x" onerror="document.body.style.background='#fecaca';document.body.insertAdjacentHTML('afterbegin','<h2>Página alterada por XSS</h2>')">`,
        description: 'No necesita etiqueta <script>: usa onerror.',
      },
      {
        label: 'Intento de robo de sesión',
        value:
          "<script>var c;try{c=document.cookie||'(vacía)'}catch(e){c='bloqueado ('+e.name+')'}document.write('<p>Cookie de sesión leída por el script: '+c+'</p>')</script>",
        description: 'Muestra que el sandbox y la cookie HttpOnly impiden leer la sesión.',
      },
    ],
  },

  createState() {
    return {
      vulnerable: createScenario(),
      secure: createScenario(),
    };
  },

  snapshot(state) {
    return {
      comments: {
        vulnerable: state.vulnerable.comments.length,
        secure: state.secure.comments.length,
      },
    };
  },

  run(state, mode: LabMode, input: string): LabRunResult {
    const max = mode === 'secure' ? 280 : 2000;
    if (input.trim().length === 0) {
      return {
        mode,
        countsForProgress: false,
        exploited: false,
        blocked: true,
        httpStatus: 400,
        summary: 'El comentario no puede estar vacío.'
      };
    }
    if (input.length > max) {
      return {
        mode,
        countsForProgress: false,
        exploited: false,
        blocked: true,
        httpStatus: 400,
        summary: `Entrada rechazada por validación: supera ${max} caracteres.`
      };
    }


    // Seleccionar exclusivamente el escenario correspondiente.
    const scenario = state[mode];

    // Limitar la cantidad de comentarios de cada escenario.
    if (scenario.comments.length >= 30) {
      scenario.comments.splice(2, 1);
    }

    const comment = {
      id: scenario.nextId++,
      author: 'usted',
      text: input,
    };

    scenario.comments.push(comment);


    const html = renderComments([comment], mode);
    const active = ACTIVE_CONTENT.test(html);
    return {
      mode,
      countsForProgress: mode === 'vulnerable' || !active,
      exploited: active,
      blocked: mode === 'secure' && ACTIVE_CONTENT.test(input),
      httpStatus: 201,
      html,
      operation: html,
      renderUrl: `/api/labs/xss/page?mode=${mode}&t=${Date.now()}`,
      summary: active
        ? 'El servidor emitió el comentario como HTML activo: el navegador ejecutará el código inyectado.'
        : mode === 'secure' && ACTIVE_CONTENT.test(input)
          ? 'La entrada se codificó: el navegador la muestra como texto y no la ejecuta.'
          : 'Comentario publicado.',
    };
  },

  registerRoutes(router, { getState }) {
    router.get('/page', (req, res) => {
      const mode: LabMode = req.query.mode === 'secure' ? 'secure' : 'vulnerable';
      const state = getState(req.user!.id);
      // CSP "sandbox": origen opaco, sin acceso a cookies, almacenamiento ni a la API de la plataforma.
      const csp =
        mode === 'vulnerable'
          ? "sandbox allow-scripts allow-modals; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'"
          : "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'";
      res.setHeader('Content-Security-Policy', csp);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.status(200).send(renderPage(state, mode));
    });
  },
};
