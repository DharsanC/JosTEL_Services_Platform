'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, LogIn, User } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Login failed.');
        setLoading(false);
        return;
      }

      router.push(data.redirectTo || '/');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-dvh w-full items-center justify-center overflow-x-hidden bg-[#071B35] px-4 py-6 sm:px-6 lg:pt-[13.3dvh] lg:pr-[14vw] lg:pb-[30dvh] lg:pl-[45.5vw] xl:pr-[21vw] xl:pl-[46vw]">
      {/* Exact uploaded workspace background image — desktop (1024px+) only */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden bg-cover bg-center bg-no-repeat lg:block"
        style={{ backgroundImage: "url('/images/login-bg.webp')" }}
      />

      {/* Compact login card: inside central red-marked area on desktop, centered on mobile/tablet */}
      <div className="relative z-10 w-full max-w-[380px] sm:max-w-[392px] lg:max-w-[356px] xl:max-w-[368px] 2xl:max-w-[396px]">
        <section
          aria-labelledby="login-heading"
          className="rounded-2xl border border-[#008CFF]/35 bg-[#071B35]/82 p-5 shadow-[0_24px_56px_rgba(3,10,22,0.72)] ring-1 ring-inset ring-white/[0.07] backdrop-blur-md lg:px-5 lg:py-4 2xl:p-6"
        >
          <div className="flex items-center gap-3 border-b border-[#008CFF]/20 pb-3.5 lg:pb-3 2xl:pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#008CFF]/40 bg-[#071B35] text-sm font-bold tracking-wider text-white 2xl:h-11 2xl:w-11">
              <span>JT</span>
              <span
                aria-hidden="true"
                className="ml-0.5 h-1.5 w-1.5 rounded-full bg-[#FF7900]"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-white 2xl:text-xl">
                JosTEL Portal
              </h1>
              <p className="truncate text-xs text-[#B8C3D1]">
                Joseph&apos;s Technology Enhanced Learning
              </p>
            </div>
          </div>

          <div className="mt-3.5 lg:mt-3 2xl:mt-4">
            <h2 id="login-heading" className="text-base font-semibold text-white">
              Sign in to your account
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#B8C3D1]">
              Enter your assigned username and password. Accounts are managed by Admin and Co-Ordinator.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 lg:mt-3.5 lg:space-y-3 2xl:mt-5 2xl:space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-[#FF7900]/60 bg-[#FF7900]/15 px-3 py-2 text-xs font-medium text-white 2xl:px-3.5 2xl:py-2.5 2xl:text-sm"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="username"
                className="mb-1 block text-xs font-medium tracking-wide text-[#B8C3D1] 2xl:mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#B8C3D1]" />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  className="min-h-[44px] w-full rounded-lg border border-[#008CFF]/30 bg-[#071B35]/75 py-2 pr-3.5 pl-10 text-sm text-white placeholder:text-[#B8C3D1]/60 transition-colors focus:border-[#008CFF] focus:bg-[#071B35]/95 focus:outline-none focus:ring-2 focus:ring-[#008CFF]/30 lg:min-h-[40px] 2xl:min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1 block text-xs font-medium tracking-wide text-[#B8C3D1] 2xl:mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#B8C3D1]" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="min-h-[44px] w-full rounded-lg border border-[#008CFF]/30 bg-[#071B35]/75 py-2 pr-11 pl-10 text-sm text-white placeholder:text-[#B8C3D1]/60 transition-colors focus:border-[#008CFF] focus:bg-[#071B35]/95 focus:outline-none focus:ring-2 focus:ring-[#008CFF]/30 lg:min-h-[40px] 2xl:min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#B8C3D1] transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-1 flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#FF7900] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#e56d00] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#071B35] disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-[42px] 2xl:min-h-[46px]"
            >
              <LogIn className="h-4 w-4" />
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
            </button>
          </form>

          <p className="mt-4 border-t border-[#008CFF]/15 pt-3 text-center text-[11px] text-[#B8C3D1]/80 lg:mt-3.5 lg:pt-2.5 2xl:mt-5 2xl:pt-3.5">
            JosTEL Service Management Platform
          </p>
        </section>
      </div>
    </main>
  );
}
