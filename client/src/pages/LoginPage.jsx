import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../utils/helpers';
import { FormInput, Button } from '../components/FormElements';

export const LoginPage = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@grocery.com');
  const [password, setPassword] = useState('Admin@123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await login({ email, password });
      if (response.success) {
        navigate('/dashboard');
      } else {
        setError(response.error || 'Login failed');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-hero-gradient">
      <div className="relative w-full max-w-xl overflow-hidden rounded-[36px] border border-white/10 bg-slate-950/95 shadow-glow">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_28%)]" />
        <div className="relative grid gap-6 p-10 md:grid-cols-[1.2fr_1fr]">
          <div className="rounded-3xl bg-slate-900/90 p-8 shadow-xl shadow-slate-950/40">
            <h1 className="text-4xl font-bold text-white mb-4">Welcome Back</h1>
            <p className="text-slate-400 leading-7">
              Manage grocery inventory, track sales, and monitor stock all from one elegant dashboard.
            </p>
            <div className="mt-8 space-y-3 text-sm text-slate-300">
              <p className="flex items-center gap-2">✨ Modern dark theme UI</p>
              <p className="flex items-center gap-2">📈 Sales & stock dashboards</p>
              <p className="flex items-center gap-2">🔒 Secure role-based access</p>
            </div>
          </div>
          <div className="rounded-[32px] bg-slate-950/90 p-8 shadow-2xl shadow-slate-950/40 border border-slate-700/50">
            <h2 className="text-3xl font-semibold text-white mb-6">Login</h2>
            <form onSubmit={handleSubmit}>
              <FormInput
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <FormInput
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              {error && <div role="alert" className="rounded-3xl bg-rose-500/10 border border-rose-500/20 px-4 py-3 text-sm text-rose-200 mb-4">{error}</div>}
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={loading}
              >
                {loading ? 'Logging in...' : 'Login'}
              </Button>
            </form>
            {import.meta.env.DEV && (
              <p className="text-center text-slate-400 mt-5 text-sm">
                Demo: admin@grocery.com / Admin@123
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
