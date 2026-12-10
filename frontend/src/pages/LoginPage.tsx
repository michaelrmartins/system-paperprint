import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { extractApiError } from '../lib/errors';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [loginVal, setLoginVal] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(loginVal, password);
      navigate('/');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-gray-50 via-white to-gray-100 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950">
      <main className="flex-1 flex items-center justify-center p-4">
      <div className="w-full max-w-sm animate-slideUp">
        <div className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-3xl shadow-glass dark:shadow-glass-dark p-9">
          <div className="flex flex-col items-center mb-9">
            {/* Animated mark (SVG with CSS/SMIL animation; honours prefers-reduced-motion).
                Decorative: the product name is in the text right below. */}
            <img src="/logo-animated-light.svg" alt="" aria-hidden="true" className="w-60 h-auto select-none block dark:hidden" draggable={false} />
            <img src="/logo-animated-dark.svg" alt="" aria-hidden="true" className="w-60 h-auto select-none hidden dark:block" draggable={false} />
            {/* Negative margin: the SVG viewBox has empty space below the animation path */}
            <h1 className="-mt-5 flex items-center gap-2 text-[15px] tracking-tight">
              <span className="font-semibold text-gray-900 dark:text-white">Paperprint</span>
              <span className="h-4 w-px bg-gray-300 dark:bg-gray-700" aria-hidden="true" />
              <span className="text-gray-500 dark:text-gray-400">Controle de impressão</span>
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Usuário"
              value={loginVal}
              onChange={(e) => setLoginVal(e.target.value)}
              placeholder="login"
              autoFocus
              autoComplete="username"
            />
            <Input
              label="Senha"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
            />

            {error && (
              <p className="text-[14px] text-red-500 text-center animate-fadeIn">{error}</p>
            )}

            <Button
              type="submit"
              loading={loading}
              className="w-full justify-center mt-2"
            >
              Entrar
            </Button>
          </form>
        </div>
      </div>
      </main>

      <footer className="py-5 text-center text-[12px] text-gray-400 dark:text-gray-500">
        Faculdade de Medicina de Campos — {new Date().getFullYear()}
      </footer>
    </div>
  );
}
