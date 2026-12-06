// Inicializa las cuentas de administrador, docente y estudiante.
// Ejecutar mediante: npm run db:seed
// Las contraseñas se obtienen de .env, nunca del código.

import { loadConfig } from '../config.js';
import { DuplicateError, type Role, type User } from '../domain.js';
import { hashPassword } from '../security/password.js';
import { PgRepository } from './pgRepository.js';

const config = loadConfig();

if (!config.databaseUrl) {
  throw new Error('Configure DATABASE_URL en .env');
}

const repo = PgRepository.fromUrl(config.databaseUrl);

// Configuración de las cuentas iniciales.
const accounts: Array<[
  string | undefined,
  string | undefined,
  string,
  Role
]> = [
  [
    process.env.SEED_ADMIN_EMAIL,
    process.env.SEED_ADMIN_PASSWORD,
    'Administrador',
    'administrador'
  ],
  [
    process.env.SEED_TEACHER_EMAIL,
    process.env.SEED_TEACHER_PASSWORD,
    'Docente de prueba',
    'docente'
  ],
  [
    process.env.SEED_STUDENT_EMAIL,
    process.env.SEED_STUDENT_PASSWORD,
    'Estudiante de prueba',
    'estudiante'
  ],
];

// Almacena las cuentas creadas o recuperadas.
const users = new Map<Role, User>();

try {

  console.log('\n=== Inicialización de SecureLab ===\n');

  // Creación y recuperación de cuentas.
  for (const [email, password, displayName, role] of accounts) {

    if (!email || !password) {
      console.warn(
        `Omitido ${role}: falta correo o contraseña en .env`
      );
      continue;
    }

    if (password.length < 10) {
      throw new Error(
        `La contraseña de ${role} debe tener al menos 10 caracteres`
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    let user = await repo.findUserByEmail(normalizedEmail);

    if (!user) {

      try {

        await repo.createUser({
          email: normalizedEmail,
          displayName,
          role,
          passwordHash: await hashPassword(
            password,
            config.scryptN
          ),
          teacherId: null
        });

        console.log(`Cuenta ${role} creada: ${normalizedEmail}`);

      } catch (err) {

        if (!(err instanceof DuplicateError)) {
          throw err;
        }

        console.log(`La cuenta ${normalizedEmail} ya existía.`);
      }

      user = await repo.findUserByEmail(normalizedEmail);

    } else {

      console.log(`Cuenta existente: ${normalizedEmail}`);

    }

    if (!user) {
      throw new Error(
        `No se pudo recuperar la cuenta ${normalizedEmail}`
      );
    }

    // Verifica que una cuenta existente tenga el rol esperado.
    if (user.role !== role) {
      throw new Error(
        `La cuenta ${normalizedEmail} tiene un rol diferente al esperado`
      );
    }

    users.set(role, user);
  }

  // Asignación académica inicial.
  console.log('\n=== Asignaciones académicas ===\n');

  const teacher = users.get('docente');
  const student = users.get('estudiante');

  if (teacher && student) {

    if (student.teacherId === null) {

      const assigned = await repo.assignTeacher(
        student.id,
        teacher.id
      );

      if (!assigned) {
        throw new Error(
          'No se pudo realizar la asignación académica'
        );
      }

      console.log(
        `Estudiante ${student.email} asignado a ${teacher.email}`
      );

    } else if (student.teacherId === teacher.id) {

      console.log('La asignación académica ya existe.');

    } else {

      console.warn(
        'El estudiante tiene otro docente asignado. ' +
        'Se conserva la asignación existente.'
      );

    }

  } else {

    console.warn(
      'Asignación omitida: falta la cuenta docente o estudiante.'
    );

  }

  console.log('\n=== Inicialización finalizada ===\n');

} finally {

  await repo.close();

}