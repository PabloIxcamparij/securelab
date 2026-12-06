import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { Alert, Button, Card, Input } from '../components/ui';
import { Link, useRouter } from '../router';

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-slate-100 to-slate-200 px-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-slate-900 font-semibold text-white">SL</div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
        </div>
        <Card className="p-6">{children}</Card>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const { navigate } = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No fue posible iniciar sesión.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="SecureLab" subtitle="Plataforma educativa de ciberseguridad en aplicaciones web">
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="Correo" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input label="Contraseña" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Ingresando…' : 'Iniciar sesión'}
        </Button>
        <p className="text-center text-sm text-slate-600">
          ¿No tiene cuenta?{' '}
          <Link to="/registro" className="font-medium text-slate-900 underline">
            Regístrese
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { navigate } = useRouter();
  const [form, setForm] = useState({ displayName: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) return setError('Las contraseñas no coinciden.');
    setBusy(true);
    try {
      await api.register(form.displayName, form.email, form.password);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No fue posible completar el registro.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Crear cuenta" subtitle="Las cuentas nuevas se crean con el rol de estudiante">
      {done ? (
        <div className="space-y-4">
          <Alert tone="success">Cuenta creada correctamente. Ya puede iniciar sesión.</Alert>
          <Button className="w-full" onClick={() => navigate('/login')}>
            Ir a iniciar sesión
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Input label="Nombre completo" value={form.displayName} onChange={set('displayName')} maxLength={60} required />
          <Input label="Correo" type="email" autoComplete="email" value={form.email} onChange={set('email')} required />
          <Input label="Contraseña (mínimo 10 caracteres)" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} minLength={10} maxLength={128} required />
          <Input label="Confirmar contraseña" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required />
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Creando cuenta…' : 'Registrarse'}
          </Button>
          <p className="text-center text-sm text-slate-600">
            ¿Ya tiene cuenta?{' '}
            <Link to="/login" className="font-medium text-slate-900 underline">
              Inicie sesión
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
