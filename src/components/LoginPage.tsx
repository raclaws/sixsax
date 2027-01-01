import { Loader2, LogOut, ShieldAlert, Users } from 'lucide-react';
import { useAuth } from './AuthContext';

function CadenceMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <div
      className={`${className} rounded-[6px] bg-[#5E6AD2] flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-white" fill="none">
        <path
          d="M3 10.5 10.5 3M5.5 13 13 5.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

/**
 * Abstract hairline cadence motif evoking ordered keyboard-driven rows
 * without fake dashboard metrics or stock imagery.
 */
function CadenceBrandMotif() {
  return (
    <svg
      viewBox="0 0 420 220"
      fill="none"
      className="w-full max-w-[420px] h-auto select-none"
      aria-hidden="true"
    >
      {/* Subtle vertical grid guides */}
      <line x1="0" y1="20" x2="420" y2="20" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
      <line x1="0" y1="68" x2="420" y2="68" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
      <line x1="0" y1="116" x2="420" y2="116" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
      <line x1="0" y1="164" x2="420" y2="164" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
      <line x1="0" y1="212" x2="420" y2="212" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />

      {/* Row 1 — active focused highlight */}
      <rect
        x="0"
        y="28"
        width="420"
        height="32"
        rx="6"
        fill="rgba(255,255,255,0.035)"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="1"
      />
      <circle cx="20" cy="44" r="5" stroke="#7C86E8" strokeWidth="1.5" />
      <path d="M20 44 L20 39 A5 5 0 0 1 25 44 Z" fill="#7C86E8" />
      <rect x="40" y="40" width="38" height="8" rx="3" fill="rgba(255,255,255,0.14)" />
      <rect x="92" y="40" width="168" height="8" rx="3" fill="rgba(255,255,255,0.28)" />
      <rect x="356" y="40" width="44" height="8" rx="3" fill="rgba(255,255,255,0.12)" />

      {/* Row 2 */}
      <circle cx="20" cy="92" r="5" stroke="#8B8E98" strokeWidth="1.4" />
      <rect x="40" y="88" width="38" height="8" rx="3" fill="rgba(255,255,255,0.08)" />
      <rect x="92" y="88" width="132" height="8" rx="3" fill="rgba(255,255,255,0.14)" />
      <rect x="368" y="88" width="32" height="8" rx="3" fill="rgba(255,255,255,0.08)" />

      {/* Row 3 */}
      <circle cx="20" cy="140" r="5" stroke="#EAB308" strokeWidth="1.4" strokeDasharray="2 2" />
      <rect x="40" y="136" width="38" height="8" rx="3" fill="rgba(255,255,255,0.08)" />
      <rect x="92" y="136" width="194" height="8" rx="3" fill="rgba(255,255,255,0.14)" />
      <rect x="352" y="136" width="48" height="8" rx="3" fill="rgba(255,255,255,0.08)" />

      {/* Row 4 */}
      <circle cx="20" cy="188" r="5" fill="#5E6AD2" fillOpacity="0.9" />
      <path
        d="M17.6 188.2 19.3 189.9 22.6 186.4"
        stroke="#FFFFFF"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="40" y="184" width="38" height="8" rx="3" fill="rgba(255,255,255,0.06)" />
      <rect x="92" y="184" width="148" height="8" rx="3" fill="rgba(255,255,255,0.10)" />
      <rect x="362" y="184" width="38" height="8" rx="3" fill="rgba(255,255,255,0.06)" />
    </svg>
  );
}

export function LoginPage({ mode }: { mode: 'signin' | 'unauthorized' }) {
  const { user, error, busy, signInWithGoogle, signOut } = useAuth();

  return (
    <div className="min-h-screen w-full bg-[#0E0E10] text-[#E6E8EC] grid grid-cols-1 lg:grid-cols-[52%_48%]">
      {/* Left Brand Panel */}
      <section
        aria-label="Cadence overview"
        className="flex flex-col justify-between p-8 sm:p-12 lg:p-14 bg-[#0E0E10] border-b lg:border-b-0 lg:border-r border-white/[0.06]"
      >
        <div className="flex items-center gap-2.5">
          <CadenceMark className="w-6 h-6" />
          <span className="text-[14px] font-semibold tracking-tight text-zinc-100 whitespace-nowrap">
            Cadence
          </span>
        </div>

        <div className="hidden lg:flex flex-col gap-10 py-10">
          <CadenceBrandMotif />
          <div className="space-y-3 max-w-[420px]">
            <h1 className="text-[28px] font-semibold tracking-[-0.025em] leading-[1.2] text-zinc-100 [text-wrap:balance]">
              Built for calm, keyboard-first focus.
            </h1>
            <p className="text-[14px] text-zinc-400 leading-relaxed">
              Your workspace stays fast and local in this browser. Sign-in protects access cleanly without slowing down everyday work.
            </p>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-3 text-[12px] text-muted">
          <span>Local-first storage</span>
          <span aria-hidden="true">·</span>
          <span>Encrypted vault ready</span>
          <span aria-hidden="true">·</span>
          <span>Single-owner mode</span>
        </div>
      </section>

      {/* Right Sign-In Panel */}
      <main className="flex items-center justify-center p-8 sm:p-12 bg-[#131316]">
        <div className="w-full max-w-[360px] space-y-7 cadence-overlay-in">
          {mode === 'unauthorized' ? (
            <>
              <div className="space-y-2">
                <div className="w-9 h-9 rounded-[8px] bg-red-500/12 border border-red-500/20 flex items-center justify-center text-red-300 mb-3">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-zinc-100">
                  Access restricted
                </h2>
                <p className="text-[13px] text-zinc-400 leading-relaxed">
                  {user?.email ? (
                    <>
                      <span className="font-mono text-zinc-200">{user.email}</span> does not have access to this workspace. It is currently reserved for its owner.
                    </>
                  ) : (
                    'This account does not have access to this workspace.'
                  )}
                </p>
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-[12px] text-red-300 bg-red-500/10 border border-red-500/20 rounded-[6px] px-3 py-2 leading-relaxed"
                >
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => void signOut()}
                className="w-full h-10 px-4 rounded-[8px] bg-[#E6E8EC] hover:bg-white disabled:opacity-60 text-[#0E0E10] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
                <span>Switch account</span>
              </button>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-zinc-100">
                  Sign in to Cadence
                </h2>
                <p className="text-[13px] text-zinc-400 leading-relaxed">
                  Private workspace access. Continue with your authorized Google account.
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void signInWithGoogle()}
                  className="w-full h-10 px-4 rounded-[8px] bg-[#E6E8EC] hover:bg-white disabled:opacity-60 text-[#0E0E10] text-[13px] font-medium inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <GoogleGlyph />
                  )}
                  <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
                </button>

                {error && (
                  <p
                    role="alert"
                    className="text-[12px] text-red-300 bg-red-500/10 border border-red-500/20 rounded-[6px] px-3 py-2 leading-relaxed"
                  >
                    {error}
                  </p>
                )}
              </div>

              {/* Subtle disabled multi-user hint */}
              <div className="pt-5 border-t border-white/[0.06] space-y-2">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="w-full h-9 px-3 rounded-[7px] border border-white/[0.06] bg-white/[0.015] flex items-center justify-between gap-2 text-[12px] text-muted cursor-not-allowed whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Invite teammates</span>
                  </span>
                  <span className="text-[11px] font-mono shrink-0">
                    Unavailable
                  </span>
                </button>
                <p className="text-[11px] text-muted leading-relaxed">
                  Team workspaces and role invites will unlock when multi-user mode is enabled.
                </p>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
