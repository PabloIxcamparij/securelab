import type { LabRunResult } from '../api';

export const lessons = {
  sqli: {
    title: 'Inyección SQL',
    stages: ['Entrada de búsqueda', 'Construcción SQL', 'Motor de base de datos', 'Respuesta'],
    vulnerable: ['Se recibe el término de búsqueda.', 'La concatenación mezcla datos e instrucciones SQL.', 'El motor interpreta la consulta construida.', 'Se devuelven filas o un mensaje de error.'],
    secure: ['Se recibe y valida la entrada.', 'La consulta usa parámetros; el valor no modifica su estructura.', 'El motor recibe la consulta y los datos por separado.', 'Se presentan los resultados de la búsqueda.'],
    risk: 'La concatenación permite que datos externos alteren la estructura de la consulta.',
    prevention: 'Utilizar consultas parametrizadas, validar la longitud y evitar exponer errores internos.',
    notes: [
      { title: 'Separar instrucciones y datos', vulnerable: 'La variable de búsqueda se concatena al SQL.', secure: 'El marcador ? mantiene la estructura SQL separada del valor.', v: /\+\s*q\b/, s: /LIKE\s+\?|\.all\(term\)/ },
      { title: 'Validación de entrada', vulnerable: 'El término se utiliza directamente.', secure: 'Se limita la longitud antes de ejecutar la consulta.', v: /req\.query/, s: /\.length\s*>/ },
    ],
  },
  xss: {
    title: 'Cross-Site Scripting',
    stages: ['Entrada del comentario', 'Preparación de HTML', 'Interpretación del navegador', 'Vista del foro'],
    vulnerable: ['Se recibe el comentario.', 'El texto se incorpora al HTML sin codificar.', 'El navegador puede interpretar contenido como marcado activo.', 'El foro muestra el contenido dentro del entorno aislado.'],
    secure: ['Se recibe y valida el comentario.', 'Se codifican caracteres especiales para el contexto HTML.', 'El navegador interpreta el contenido codificado como texto.', 'El foro muestra el comentario sin ejecutar código inyectado.'],
    risk: 'Insertar texto no confiable directamente en HTML puede convertirlo en contenido activo.',
    prevention: 'Codificar la salida según su contexto y mantener CSP y el sandbox como defensas adicionales.',
    notes: [
      { title: 'Codificación de salida', vulnerable: 'El texto y el autor se insertan directamente.', secure: 'escapeHtml transforma caracteres especiales antes de generar HTML.', v: /\.map\(/, s: /escapeHtml\(c\./ },
      { title: 'Defensa en profundidad', vulnerable: 'La inserción directa no distingue texto de marcado.', secure: 'CSP y cookies HttpOnly reducen riesgos adicionales; no sustituyen la codificación.', v: /c\.text/, s: /Content-Security-Policy|HttpOnly/ },
    ],
  },
  access: {
    title: 'Control de acceso',
    stages: ['Solicitud de recurso', 'Identidad y búsqueda', 'Autorización', 'Respuesta'],
    vulnerable: ['Se recibe el identificador solicitado.', 'Se identifica al usuario y se busca el recurso.', 'El escenario no verifica la propiedad del recurso.', 'Se entrega el recurso si existe.'],
    secure: ['Se recibe y valida el identificador.', 'Se identifica al usuario y se busca el recurso.', 'Se verifica si el usuario está autorizado a acceder.', 'Se entrega el recurso autorizado o se rechaza la solicitud.'],
    risk: 'La autenticación no sustituye la autorización sobre cada recurso solicitado.',
    prevention: 'Comprobar permisos y propiedad en el servidor antes de entregar recursos; registrar accesos denegados.',
    notes: [
      { title: 'Verificación de propiedad', vulnerable: 'Se devuelve la factura sin comprobar su propietario.', secure: 'Se compara el propietario con la identidad autenticada.', v: /res\.json\(factura\)/, s: /ownerId|esDueno/ },
      { title: 'Denegación de acceso', vulnerable: 'La existencia del recurso es suficiente para entregarlo.', secure: 'La falta de autorización produce una respuesta 403.', v: /if\s*\(!factura\)/, s: /403|acceso_denegado/ },
    ],
  },
};
export function lessonFor(key: string) {
  return Object.prototype.hasOwnProperty.call(lessons, key) ? lessons[key as keyof typeof lessons] : undefined;
}
export function outcome(r: LabRunResult) {
  if (r.countsForProgress === false && !r.exploited) return { label: 'Actividad no acreditada', tone: 'amber' as const, detail: 'La ejecución no satisface los criterios académicos. Consulta la respuesta del servidor.' };
  if (r.exploited) return { label: 'Vulnerabilidad demostrada', tone: 'red' as const, detail: 'El laboratorio reporta un comportamiento inseguro. Revisa la evidencia devuelta.' };
  if (r.blocked) return { label: 'Entrada o acceso bloqueado', tone: 'green' as const, detail: 'El laboratorio reporta un bloqueo; revisa el motivo en la respuesta.' };
  if (r.httpStatus === 404) return { label: 'Recurso inexistente', tone: 'slate' as const, detail: 'No se encontró el recurso. Esto no demuestra por sí solo un control de autorización.' };
  return { label: 'Sin explotación reportada', tone: 'slate' as const, detail: 'Esta entrada no produjo una explotación reportada. Una sola ejecución no garantiza la seguridad general.' };
}
