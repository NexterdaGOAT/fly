import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, LogOut, UserCheck, X } from 'lucide-react';

interface AccountModalProps {
  activeUsername: string | null;
  knownUsernames: string[];
  onSignIn: (username: string, password: string) => Promise<string | null>;
  onCreateAccount: (username: string, password: string) => Promise<string | null>;
  onSignOut: () => void;
  onClose: () => void;
}

export function AccountModal({
  activeUsername,
  knownUsernames,
  onSignIn,
  onCreateAccount,
  onSignOut,
  onClose,
}: AccountModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>(knownUsernames.length > 0 ? 'signin' : 'signup');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const err =
        mode === 'signin'
          ? await onSignIn(username, password)
          : await onCreateAccount(username, password);
      if (err) {
        setError(err);
      } else {
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75"
      style={{
        paddingTop: 'max(10px, env(safe-area-inset-top))',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(10px, env(safe-area-inset-left))',
        paddingRight: 'max(10px, env(safe-area-inset-right))',
      }}
    >
      <div
        className="w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/15 p-4 sm:p-6 shadow-2xl text-slate-100"
        style={{ background: 'rgba(10, 18, 28, 0.96)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-sky-400" />
              {activeUsername ? 'Pilot Profile' : 'Optional Pilot Login'}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Optional · Stored locally in this browser with hashed password
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {activeUsername ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-3 text-center">
              <div className="text-[10px] uppercase tracking-widest text-sky-300 font-semibold">
                Signed In
              </div>
              <div className="font-display text-xl font-bold text-white mt-0.5">
                @{activeUsername}
              </div>
              <div className="text-[11px] text-slate-300 mt-1">
                Your credits, planes, and progress save automatically under this profile.
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                Keep Playing
              </button>
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  onClose();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-400/40 bg-red-500/15 hover:bg-red-500/25 text-red-200 font-semibold text-sm cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                }}
                className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  mode === 'signin'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  mode === 'signup'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {mode === 'signin' && knownUsernames.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {knownUsernames.slice(0, 4).map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      setUsername(name);
                      setError(null);
                    }}
                    className="px-2 py-0.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 text-[11px] text-sky-200 cursor-pointer"
                  >
                    @{name}
                  </button>
                ))}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Username
              </label>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. Maverick737"
                maxLength={20}
                className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 4 characters"
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 pr-10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-1.5 text-xs text-red-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              {busy
                ? 'Please wait...'
                : mode === 'signin'
                  ? 'Sign In'
                  : 'Create Pilot Account'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 rounded-xl border border-white/10 text-slate-300 hover:text-white hover:bg-white/5 text-xs font-medium cursor-pointer"
            >
              Skip — Play as Guest
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
