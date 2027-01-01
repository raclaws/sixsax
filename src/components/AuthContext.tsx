import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import {
  ActiveWorkspaceContext,
  resolveUserWorkspaceAccess,
} from '../lib/authConfig';

export type AuthStatus = 'loading' | 'signed_out' | 'unauthorized' | 'authorized';

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

export interface SignOutOptions {
  /** Reserved hook for future multi-user / enterprise DLP wipe-on-sign-out. */
  clearLocalCache?: boolean;
}

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUserSummary | null;
  workspace: ActiveWorkspaceContext | null;
  error: string | null;
  busy: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: (options?: SignOutOptions) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function friendlyAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in was canceled before finishing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked by your browser. Please allow pop-ups and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Google sign-in. Check your connection and retry.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This preview domain is not yet authorized in Firebase Authentication.';
  }
  return 'Could not complete sign-in. Please try again.';
}

export function AuthProvider({
  children,
  overrideValue,
}: {
  children: ReactNode;
  overrideValue?: AuthContextValue;
}) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [workspace, setWorkspace] = useState<ActiveWorkspaceContext | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (overrideValue) return;
    void testConnection();

    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (cancelled) return;
      if (!fbUser) {
        setUser(null);
        setWorkspace(null);
        setStatus('signed_out');
        return;
      }

      const summary: AuthUserSummary = {
        uid: fbUser.uid,
        email: fbUser.email,
        displayName: fbUser.displayName,
        photoURL: fbUser.photoURL,
        emailVerified: fbUser.emailVerified,
      };
      setUser(summary);
      setStatus('loading');

      try {
        const result = await resolveUserWorkspaceAccess(fbUser);
        if (cancelled) return;
        if (result.allowed) {
          setWorkspace(result.workspace);
          setStatus('authorized');
          setError(null);
        } else {
          setWorkspace(null);
          setStatus('unauthorized');
        }
      } catch (err) {
        if (cancelled) return;
        console.error('Failed to verify workspace access:', err);
        setWorkspace(null);
        setError('Unable to verify workspace access. Please try signing in again.');
        setStatus('unauthorized');
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [overrideValue]);

  const signInWithGoogle = useCallback(async () => {
    if (overrideValue) {
      await overrideValue.signInWithGoogle();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  }, [overrideValue]);

  const signOut = useCallback(
    async (options?: SignOutOptions) => {
      if (overrideValue) {
        await overrideValue.signOut(options);
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await firebaseSignOut(auth);
        setUser(null);
        setWorkspace(null);
        setStatus('signed_out');
      } catch {
        setError('Failed to sign out. Please try again.');
      } finally {
        setBusy(false);
      }
    },
    [overrideValue]
  );

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () =>
      overrideValue ?? {
        status,
        user,
        workspace,
        error,
        busy,
        signInWithGoogle,
        signOut,
        clearError,
      },
    [
      overrideValue,
      status,
      user,
      workspace,
      error,
      busy,
      signInWithGoogle,
      signOut,
      clearError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}

/** Returns null when rendered outside AuthProvider (keeps standalone workspace tests isolated). */
export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
