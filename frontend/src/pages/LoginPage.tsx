import { FormEvent, useState } from 'react';
import { api, User } from '../api';

interface LoginPageProps {
  onAuthSuccess: (user: User) => void;
}

export function LoginPage({ onAuthSuccess }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === 'register';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const result =
        mode === 'login'
          ? await api.login(username, password)
          : await api.register(name, username, password);
      onAuthSuccess(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado');
    } finally {
      setSubmitting(false);
    }
  }

  function toggleMode() {
    setMode(isRegister ? 'login' : 'register');
    setError('');
  }

  return (
    <main className="login-screen">
      <h1 className="login-brand">TIENDA</h1>

      <div className="login-form-wrap">
        <form className="login-form" onSubmit={handleSubmit}>
          {isRegister && (
            <div>
              <label className="login-label" htmlFor="name">
                NOMBRE
              </label>
              <input
                id="name"
                name="name"
                type="text"
                className="sharp-input sharp-input--lg"
                placeholder="Customer 1"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                autoComplete="name"
                enterKeyHint="next"
              />
            </div>
          )}

          <div>
            <label className="login-label" htmlFor="username">
              USUARIO
            </label>
            <input
              id="username"
              name="username"
              type="text"
              className="sharp-input sharp-input--lg"
              placeholder="customer1"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
            />
          </div>

          <div>
            <label className="login-label" htmlFor="password">
              CONTRASEÑA
            </label>
            {isRegister && (
              <p id="password-hint" className="login-hint">
                Mínimo 8 caracteres.
              </p>
            )}
            <input
              id="password"
              name="password"
              type="password"
              className="sharp-input sharp-input--lg"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              aria-describedby={isRegister ? 'password-hint' : undefined}
              enterKeyHint="done"
            />
          </div>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <div className="login-actions stack-sm">
            <button className="btn btn--dark" type="submit" disabled={submitting}>
              {submitting ? 'PROCESANDO...' : isRegister ? 'CREAR CUENTA' : 'ENTRAR'}
            </button>

            <div>
              <button type="button" className="login-switch-btn" onClick={toggleMode}>
                {isRegister
                  ? '¿Ya tenés cuenta? Iniciar sesión'
                  : '¿No tenés cuenta? Registrarse'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}
