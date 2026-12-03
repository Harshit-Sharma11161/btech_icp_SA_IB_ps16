import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from './AuthContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!user) return null;

  const links = [];
  if (user.role === 'CANDIDATE') {
    links.push({ to: '/candidate', label: 'My Exams' });
  }
  if (user.role === 'PROCTOR' || user.role === 'ADMIN') {
    links.push({ to: '/proctor', label: 'Proctor Console' });
    links.push({ to: '/reports', label: 'Reports' });
  }
  if (user.role === 'ADMIN') {
    links.push({ to: '/admin', label: 'Admin' });
  }

  return (
    <header
      data-proctor="1"
      className="bg-[#1E293B] border-b border-slate-700/80 sticky top-0 z-40"
    >
      <div
        data-proctor="1"
        className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div data-proctor="1" className="flex items-center gap-4 min-w-0">
          <Link
            to={user.role === 'CANDIDATE' ? '/candidate' : user.role === 'ADMIN' ? '/admin' : '/proctor'}
            className="flex items-center gap-2 font-semibold text-[#E2E8F0] shrink-0"
          >
            <ShieldCheck className="h-5 w-5 text-[#6366F1]" />
            <span className="text-sm sm:text-base">ProctorShield</span>
          </Link>
          <nav data-proctor="1" className="flex items-center gap-1 sm:gap-2 flex-wrap">
            {links.map((item) => {
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-2.5 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#6366F1] text-white'
                      : 'text-slate-300 hover:bg-slate-700/70 hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div data-proctor="1" className="flex items-center gap-2 sm:gap-3">
          <div className="text-right">
            <p className="text-xs sm:text-sm font-medium text-[#E2E8F0] truncate max-w-[140px]">
              {user.name}
            </p>
            <p className="text-[11px] uppercase tracking-wider text-slate-400">{user.role}</p>
          </div>
          <button
            type="button"
            data-proctor="1"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}
