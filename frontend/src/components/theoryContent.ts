export interface TheoryContent {
  principle: string;
  steps: string[];
  history: { year: string; text: string }[];
  variants: { name: string; text: string }[];
  relevance: string;
  ranking: string;
  contexts: string[];
  takeaway: string;
  sources: { label: string; url: string }[];
}
const mitre = { label: 'MITRE — CWE Top 25 (2025)', url: 'https://cwe.mitre.org/top25/archive/2025/2025_cwe_top25.html' };
const injection = { label: 'OWASP Top 10:2025 — A05 Injection', url: 'https://top10.owasp.org/2025/A05_2025-Injection/' };
export const theoryContent: Record<string, TheoryContent> = {
  sqli: {
    principle: 'La frontera de seguridad está entre las instrucciones SQL y los datos. Una búsqueda nunca debería permitir que el texto ingresado cambie la estructura de una consulta.',
    steps: ['El usuario introduce un criterio de búsqueda.', 'El servidor construye una consulta. Si concatena texto no confiable, puede alterar su significado.', 'El motor interpreta la consulta con los permisos de la cuenta de la aplicación.', 'La aplicación recibe las filas o errores. En el modo seguro, los parámetros se tratan como valores y no como instrucciones.'],
    history: [{year:'1998',text:'El artículo NT Web Technology Vulnerabilities, de Rain Forest Puppy, constituye una de las primeras descripciones públicas conocidas de este problema.'},{year:'2003–2013',text:'Las fallas de inyección se consolidaron como una preocupación central en las primeras generaciones de aplicaciones web y en las listas de OWASP.'},{year:'2025',text:'OWASP mantiene la inyección en A05 y MITRE sitúa SQL Injection (CWE-89) en el segundo puesto de su Top 25.'}],
    variants: [{name:'Alteración de condiciones',text:'Una consulta pierde las restricciones lógicas que limitaban los registros visibles.'},{name:'Combinación de resultados',text:'Una consulta alterada puede recuperar información de otras tablas si la estructura y los permisos lo permiten.'},{name:'Divulgación por errores',text:'Los mensajes internos pueden revelar detalles de la estructura SQL.'},{name:'Inferencia ciega',text:'Aunque no se devuelvan datos directamente, diferencias observables en la respuesta pueden revelar información. No se simula específicamente en este laboratorio.'}],
    relevance:'Los ORM y las bibliotecas modernas reducen el riesgo, pero las consultas manuales, filtros dinámicos y usos incorrectos de parámetros pueden reintroducirlo. La conexión a una base de datos en la nube no corrige estos errores de programación.',
    ranking:'A05:2025 · CWE-89: puesto 2 (2025)', contexts:['Buscadores y filtros de productos','APIs con consultas dinámicas','Reportes y sistemas administrativos'],
    takeaway:'Una búsqueda legítima no demuestra que la consulta sea segura. Compara cómo se trata la misma entrada en ambos modos y observa las filas y los errores.',
    sources:[injection,mitre,{label:'Antecedente histórico — SQL Injection Attacks and Defense',url:'https://www.sciencedirect.com/book/9781597499637/sql-injection-attacks-and-defense'},{label:'OWASP — SQL Injection Prevention Cheat Sheet',url:'https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html'}],
  },
  xss: {
    principle:'La frontera de seguridad está entre contenido no confiable y código ejecutable. El navegador interpreta HTML y JavaScript según su contexto; no sabe por sí solo si un fragmento procede de un usuario.',
    steps:['Un usuario introduce contenido, por ejemplo un comentario.','La aplicación guarda o incorpora el contenido a una respuesta.','Si se inserta sin protección adecuada, el navegador puede interpretarlo como código activo.','En el modo seguro, la codificación contextual conserva el contenido como texto. El sandbox y CSP limitan el impacto de la demostración.'],
    history:[{year:'2000',text:'La alerta CERT CA-2000-02 documentó públicamente el riesgo de incorporar etiquetas y scripts no confiables en páginas dinámicas.'},{year:'2005',text:'Se identificó formalmente la variante basada en DOM, que puede originarse en el código ejecutado en el navegador.'},{year:'2025',text:'XSS permanece en la categoría A05 de OWASP y CWE-79 ocupa el primer puesto del Top 25 de MITRE de ese año.'}],
    variants:[{name:'XSS almacenado',text:'El contenido persiste y puede afectar a visitantes posteriores. Es el escenario principal del foro de SecureLab.'},{name:'XSS reflejado',text:'La respuesta incorpora directamente datos de una solicitud, sin necesidad de almacenarlos.'},{name:'XSS basado en DOM',text:'El código del cliente introduce datos no confiables en una operación de manipulación del DOM que los interpreta como contenido activo.'}],
    relevance:'Las aplicaciones modernas procesan comentarios, contenido enriquecido y datos de servicios externos. Los frameworks escapan muchos valores por defecto, pero las inserciones directas de HTML y componentes de terceros pueden evitar esas protecciones. HttpOnly dificulta la lectura de cookies, pero no impide todas las acciones realizadas en nombre de una víctima.',
    ranking:'A05:2025 · CWE-79: puesto 1 (2025)', contexts:['Foros y sistemas de comentarios','Editores de contenido enriquecido','Aplicaciones web de una sola página'],
    takeaway:'Observa si el navegador muestra texto o interpreta código. La codificación debe adaptarse al contexto; CSP y sandbox son capas adicionales, no sustitutos de una salida segura.',
    sources:[injection,mitre,{label:'CERT CA-2000-02 — archivo de W3C',url:'https://lists.w3.org/Archives/Public/w3c-wai-ig/2000JanMar/0302.html'},{label:'OWASP — Cross Site Scripting',url:'https://community.owasp.org/attacks/xss/'},{label:'OWASP — XSS Prevention Cheat Sheet',url:'https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html'}],
  },
  access: {
    principle:'Autenticación significa identificar al usuario; autorización significa determinar qué puede hacer. Una sesión válida no otorga permiso sobre todos los recursos del sistema.',
    steps:['El usuario autenticado solicita un recurso mediante su identificador.','El servidor identifica al usuario y localiza el recurso solicitado.','Debe verificar el permiso, la propiedad y el rol antes de entregar datos.','El servidor permite o deniega el acceso. Un recurso inexistente no equivale a un acceso autorizado.'],
    history:[{year:'2007–2013',text:'OWASP destacó las referencias directas inseguras a objetos (IDOR) como una categoría propia.'},{year:'2017–2021',text:'OWASP agrupó estos problemas dentro de Broken Access Control, que pasó del quinto puesto en 2017 al primero en 2021.'},{year:'2023–2025',text:'La autorización por objeto ocupa API1 en OWASP API Security 2023; Broken Access Control conserva A01 en OWASP Top 10:2025.'}],
    variants:[{name:'Acceso horizontal (IDOR)',text:'Un usuario obtiene datos de otro usuario con privilegios equivalentes.'},{name:'Escalada vertical',text:'Un usuario obtiene acceso a información o funciones reservadas para un rol superior.'},{name:'Autorización por objeto (BOLA)',text:'Una API omite comprobar que el solicitante tiene permiso sobre el objeto concreto.'}],
    relevance:'Las APIs y los servicios compartidos por múltiples clientes necesitan comprobar los permisos en cada operación. Ocultar botones o utilizar identificadores difíciles de adivinar no sustituye esa verificación. El mismo principio protege expedientes, facturas y el progreso de estudiantes asignados a un docente.',
    ranking:'A01:2025 · API1:2023 · CWE-862: puesto 4 (2025)', contexts:['Portales de facturación y banca','Sistemas educativos y expedientes','APIs y plataformas multiusuario'],
    takeaway:'Compara una factura propia, una ajena y un identificador inexistente. La respuesta debe depender del permiso real del usuario, no únicamente de la existencia del recurso.',
    sources:[{label:'OWASP Top 10:2025 — A01 Broken Access Control',url:'https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/'},{label:'OWASP Top 10:2021 — A01',url:'https://top10.owasp.org/2021/A01_2021-Broken_Access_Control/'},{label:'MITRE — categorías históricas de OWASP 2013',url:'https://cwe.mitre.org/data/slices/928.html'},{label:'OWASP API Security — API1:2023',url:'https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/'},mitre],
  },
};
