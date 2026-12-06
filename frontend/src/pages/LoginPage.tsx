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

  function switchMode(nextMode: 'login' | 'register') {
    setMode(nextMode);
    setError('');
  }

  return (
    <main className="auth-container">
      <div className="card">
        <h1 style={{ marginTop: 0 }}>Tienda CDS</h1>
        <p className="muted">Iniciá sesión o creá tu cuenta para ingresar.</p>

        <div className="tabs">
          <button
            type="button"
            className={mode === 'login' ? 'btn' : 'btn btn-secondary'}
            onClick={() => switchMode('login')}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'btn' : 'btn btn-secondary'}
            onClick={() => switchMode('register')}
          >
            Registrarse
          </button>
        </div>

        <form className="form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="name">Nombre</label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="username">Usuario (nickname)</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              autoComplete="username"
            />
          </div>

          <div className="field">
            <label htmlFor="password">Contraseña</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
            {mode === 'register' && <span className="muted">Mínimo 8 caracteres.</span>}
          </div>

          {error && <div className="error">{error}</div>}

          <button className="btn" type="submit" disabled={submitting}>
            {submitting
              ? 'Procesando...'
              : mode === 'login'
                ? 'Entrar'
                : 'Crear cuenta'}
          </button>
        </form>
      </div>
    </main>
  );
}
