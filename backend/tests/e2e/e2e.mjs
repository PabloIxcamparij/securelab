// Prueba funcional de extremo a extremo en un navegador real (Chromium) con capturas.
// Requiere la app corriendo (npm run dev en backend y frontend, o build de producción) y:
//   npm i -D playwright && npx playwright install chromium
//   BASE_URL=http://localhost:5173 SHOTS=./capturas node tests/e2e/e2e.mjs
// Cuentas usadas: las del modo demostración (o defina ADMIN_EMAIL, TEACHER_EMAIL y DEMO_PASSWORD).
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? './capturas';
const PWD = process.env.DEMO_PASSWORD ?? 'Demo-SecureLab-2026';
const ADMIN = process.env.ADMIN_EMAIL ?? 'admin@securelab.local';
const TEACHER = process.env.TEACHER_EMAIL ?? 'docente@securelab.local';
mkdirSync(SHOTS, { recursive: true });

const results = [];
async function check(id, name, fn) {
  try {
    await fn();
    results.push({ id, name, ok: true });
  } catch (err) {
    results.push({ id, name, ok: false, error: err.message.split('\n')[0] });
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: 'es-CR' });
const page = await ctx.newPage();
const dialogs = [];
page.on('dialog', (d) => {
  dialogs.push(d.message());
  d.dismiss().catch(() => { });
});
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const email = `e2e${Date.now()}@fidelitas.ac.cr`;

await login(ADMIN, PWD);

await page.getByRole('link', {
  name: 'Administración'
}).click();

const teacherId = await page.evaluate(async (email) => {
  const res = await fetch('/api/admin/users');
  const { users } = await res.json();

  return users.find(u => u.email === email).id;
}, TEACHER);

await Promise.all([
  page.waitForResponse(r =>
    r.request().method() === 'PATCH' &&
    r.url().endsWith('/teacher') &&
    r.status() === 200
  ),
  page.getByLabel(`Docente de ${email}`)
    .selectOption(String(teacherId)),
]);

await logout();

async function login(user, pwd) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Correo').fill(user);
  await page.getByLabel('Contraseña').fill(pwd);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByText('Módulos de vulnerabilidades').waitFor();
}
async function logout() {
  await page.getByRole('button', { name: 'Salir' }).click();
  await page.getByRole('button', { name: 'Iniciar sesión' }).waitFor();
}
async function openModule(title) {
  await page.getByRole('link', { name: 'Módulos' }).click();
  await page.getByRole('heading', { name: title }).click();
  await page.getByRole('button', { name: 'Comparar ambos modos' }).waitFor();
}
async function runWith(sample, mode) {
  await page.getByRole('button', { name: sample, exact: true }).click();
  await page.getByRole('radio', { name: mode === 'secure' ? 'Modo seguro' : 'Modo vulnerable' }).click();
  await Promise.all([page.waitForResponse((r) => r.url().includes('/run')), page.getByRole('button', { name: 'Ejecutar' }).click()]);
  await page.waitForTimeout(500);
}

await check('E2E-01', 'Registro de estudiante desde la interfaz (CU-01)', async () => {
  await page.goto(`${BASE}/registro`);
  await shot('01-registro');
  await page.getByLabel('Nombre completo').fill('Estudiante Prueba');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña (mínimo 10 caracteres)').fill('Clave larga y segura');
  await page.getByLabel('Confirmar contraseña').fill('Clave larga y segura');
  await page.getByRole('button', { name: 'Registrarse' }).click();
  await page.getByText('Cuenta creada correctamente').waitFor();
});

await check('E2E-02', 'Credenciales incorrectas muestran mensaje genérico (CU-02 alterno)', async () => {
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill('incorrecta-xyz');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByText('Correo o contraseña incorrectos.').waitFor();
  await shot('02-login-error');
});

await check('E2E-03', 'Inicio de sesión y catálogo de módulos (CU-02, CU-03)', async () => {
  await login(email, 'Clave larga y segura');
  assert((await page.getByRole('heading', { level: 2 }).count()) === 3, 'se esperaban 3 módulos');
  await shot('03-catalogo');
});

await check('E2E-04', 'SQLi: tautología expone productos ocultos en modo vulnerable (CU-04)', async () => {
  await openModule('Inyección SQL');
  await runWith('Tautología', 'vulnerable');
  await page.getByText('Ataque exitoso').waitFor();
  await page.getByText('Prototipo interno (no publicado)').waitFor();
  await shot('04-sqli-vulnerable');
});

await check('E2E-05', 'SQLi: modo seguro trata la entrada como texto', async () => {
  await runWith('Tautología', 'secure');
  await page.getByText('Ataque neutralizado').waitFor();
  assert((await page.getByText('Prototipo interno').count()) === 0, 'no debe mostrar productos ocultos');
  await shot('05-sqli-seguro');
});

await check('E2E-06', 'SQLi: comparación lado a lado con UNION', async () => {
  await page.getByRole('button', { name: 'UNION (extraer usuarios)' }).click();
  await page.getByRole('button', { name: 'Comparar ambos modos' }).click();
  await page.getByText('admin.ficticio').first().waitFor();
  await shot('06-sqli-comparacion');
});

await check('E2E-07', 'Teoría del módulo y finalización según RN-06 (CU-07, CU-09)', async () => {
  await page.getByRole('button', { name: 'Teoría', exact: true }).click();
  await page.getByText('Prevención').waitFor();
  await page.getByText('Completado').first().waitFor();
  await shot('07-sqli-teoria');
  await page.getByRole('button', { name: 'Código vulnerable vs. seguro' }).click();
  await shot('08-sqli-codigo');
});

await check('E2E-08', 'XSS: el script se ejecuta solo en el sandbox del modo vulnerable (CU-05)', async () => {
  await openModule('Cross-Site Scripting (XSS)');
  await runWith('Atributo de evento', 'vulnerable');
  const frame = page.frameLocator('iframe[title="Foro en modo vulnerable"]');
  await frame.getByText('Página alterada por XSS').waitFor({ timeout: 5000 });
  await page.waitForTimeout(400);
  await shot('09-xss-vulnerable');
});

await check('E2E-09', 'XSS: el script no puede leer la cookie de sesión (HttpOnly + sandbox)', async () => {
  await runWith('Intento de robo de sesión', 'vulnerable');
  const frame = page.frameLocator('iframe[title="Foro en modo vulnerable"]');
  await frame.getByText('Cookie de sesión leída por el script: bloqueado (SecurityError)').waitFor({ timeout: 5000 });
  await page.waitForTimeout(300);
  await shot('10-xss-cookie');
});

await check('E2E-10', 'XSS: modo seguro muestra el código como texto', async () => {
  await runWith('Script clásico', 'secure');
  // El iframe seguro tiene sandbox="" (sin scripts); Playwright no puede inyectar sus localizadores,
  // así que se inspecciona el DOM serializado del frame.
  await page.waitForTimeout(500);
  const frame = page.frames().find((f) => f.url().includes('mode=secure'));
  assert(frame, 'no se encontró el iframe seguro');
  const html = await frame.content();
  assert(html.includes("&lt;script&gt;alert('XSS')&lt;/script&gt;"), 'el payload debe aparecer codificado');
  assert(!html.includes("<script>alert('XSS')</script>"), 'no debe existir una etiqueta <script> activa');
  await shot('11-xss-seguro');
});

await check('E2E-11', 'Control de acceso: 200 indebido vs 403 (CU-06)', async () => {
  await openModule('Control de acceso defectuoso');
  await page.getByRole('button', { name: 'Factura de otro cliente' }).click();
  await page.getByRole('button', { name: 'Comparar ambos modos' }).click();
  await page.getByText('HTTP 403').waitFor();
  await page.getByText('HTTP 200').waitFor();
  await shot('12-access-comparacion');
});

await check('E2E-12', 'Progreso individual (CU-09)', async () => {
  await page.getByRole('link', { name: 'Mi progreso' }).click();
  await page.getByText('módulos completados').waitFor();
  await shot('13-progreso');
});

await check('E2E-13', 'Un estudiante no accede a administración ni por URL', async () => {
  await page.goto(`${BASE}/admin`);
  await page.getByText('No tiene permisos para ver esta sección.').waitFor();
  const status = await page.evaluate(async () => (await fetch('/api/admin/users')).status);
  assert(status === 403, `la API respondió ${status}`);
  await logout();
});

await check('E2E-14', 'Docente: seguimiento de estudiantes', async () => {
  await login(TEACHER, PWD);
  await page.getByRole('link', { name: 'Seguimiento' }).click();
  await page.getByText(email).waitFor();
  await shot('14-seguimiento-docente');
  await logout();
});

await check('E2E-15', 'Administrador: restablecer escenarios con confirmación (CU-08)', async () => {
  await login(ADMIN, PWD);
  await page.getByRole('link', { name: 'Administración' }).click();
  await page.getByRole('button', { name: 'Restablecer escenarios' }).click();
  await page.getByText('¿Confirma que desea restablecer').waitFor();
  await page.getByRole('button', { name: 'Sí, restablecer' }).click();
  await page.getByText('Cuentas y progreso conservados').waitFor();
  await shot('15-admin-reset');
});

await browser.close();
console.log('\nPruebas E2E');
for (const r of results) console.log(`${r.ok ? '✔' : '✘'} ${r.id} ${r.name}${r.ok ? '' : ` — ${r.error}`}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} aprobadas`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
