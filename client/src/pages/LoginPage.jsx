import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../components/AuthContext.jsx';
import { useToast } from '../components/ToastContext.jsx';

function routeForRole(role) {
  if (role === 'ADMIN') return '/admin';
  if (role === 'PROCTOR') return '/proctor';
  return '/candidate';
}

export default function LoginPage() {
  const { login, register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const forcedLogoutReason = location.state?.forcedLogoutReason || '';

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldError('');

    if (mode === 'register' && name.trim().length < 2) {
      setFieldError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!email.includes('@')) {
      setFieldError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setFieldError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await login(email.trim(), password)
          : await register(name.trim(), email.trim(), password);
      addToast(`Signed in as ${user.name}`, 'success');
      navigate(routeForRole(user.role), { replace: true });
    } catch (err) {
      setFieldError(err.message || 'Authentication failed');
      addToast(err.message || 'Authentication failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail, demoPass) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
    setFieldError('');
  };

  return (
    <div
      data-proctor="1"
      className="min-h-screen bg-[#0F172A] text-[#E2E8F0] flex items-center justify-center p-4"
    >
      <div
        data-proctor="1"
        className="w-full max-w-md bg-[#1E293B] border border-slate-700 rounded-2xl p-6 shadow-xl"
      >
        <div className="flex items-center gap-2.5 mb-2">
          <ShieldCheck className="h-7 w-7 text-[#6366F1]" />
          <h1 className="text-xl font-bold tracking-tight">ProctorShield</h1>
        </div>
        <p className="text-sm text-slate-400 mb-5">
          Consented Exam Integrity & Browser Overlay Monitoring
        </p>

        {forcedLogoutReason && (
          <div className="mb-4 rounded-lg border border-[#EF4444]/60 bg-[#EF4444]/15 px-3 py-2.5 text-xs text-[#FCA5A5]">
            {forcedLogoutReason}
          </div>
        )}

        <div className="grid grid-cols-2 gap-1 p-1 bg-[#0F172A] rounded-lg mb-5">
          <button
            type="button"
            data-proctor="1"
            onClick={() => {
              setMode('login');
              setFieldError('');
            }}
            className={`py-1.5 text-sm font-medium rounded-md transition-colors ${
              mode === 'login' ? 'bg-[#6366F1] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            data-proctor="1"
            onClick={() => {
              setMode('register');
              setFieldError('');
            }}
            className={`py-1.5 text-sm font-medium rounded-md transition-colors ${
              mode === 'register' ? 'bg-[#6366F1] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Register Candidate
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-sm text-[#E2E8F0] focus:border-[#6366F1] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@demo.com"
              className="w-full rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-sm text-[#E2E8F0] focus:border-[#6366F1] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-lg border border-slate-600 bg-[#0F172A] px-3 py-2 text-sm text-[#E2E8F0] focus:border-[#6366F1] focus:outline-none"
            />
          </div>

          {fieldError && (
            <div className="rounded-lg border border-[#EF4444]/50 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">
              {fieldError}
            </div>
          )}

          <button
            type="submit"
            data-proctor="1"
            disabled={submitting}
            className="w-full rounded-lg bg-[#6366F1] hover:bg-indigo-500 disabled:opacity-60 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-700">
          <p className="text-xs text-slate-400 mb-2">Demo Quick-Fill (after running seed):</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-proctor="1"
              onClick={() => fillDemo('candidate1@demo.com', 'Candidate@123')}
              className="px-2.5 py-1 rounded-md bg-slate-800 border border-slate-600 text-xs hover:bg-slate-700"
            >
              Candidate 1
            </button>
            <button
              type="button"
              data-proctor="1"
              onClick={() => fillDemo('proctor@demo.com', 'Proctor@123')}
              className="px-2.5 py-1 rounded-md bg-slate-800 border border-slate-600 text-xs hover:bg-slate-700"
            >
              Proctor
            </button>
            <button
              type="button"
              data-proctor="1"
              onClick={() => fillDemo('admin@demo.com', 'Admin@123')}
              className="px-2.5 py-1 rounded-md bg-slate-800 border border-slate-600 text-xs hover:bg-slate-700"
            >
              Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
