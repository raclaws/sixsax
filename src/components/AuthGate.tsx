import { ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { LoginPage } from './LoginPage';

export function AuthGate({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === 'loading') {
    return (
      <div
        role="status"
        aria-label="Checking session"
        className="min-h-screen w-full bg-[#0E0E10] flex items-center justify-center"
      >
        <div className="flex flex-col items-center gap-3">
          <div
            className="w-7 h-7 rounded-[6px] bg-[#5E6AD2] flex items-center justify-center animate-pulse"
            aria-hidden="true"
          >
            <svg viewBox="0 0 16 16" className="w-4 h-4 text-white" fill="none">
              <path
                d="M3 10.5 10.5 3M5.5 13 13 5.5"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <span className="text-[12px] text-muted">Checking access...</span>
        </div>
      </div>
    );
  }

  if (status === 'signed_out') {
    return <LoginPage mode="signin" />;
  }

  if (status === 'unauthorized') {
    return <LoginPage mode="unauthorized" />;
  }

  return <>{children}</>;
}
