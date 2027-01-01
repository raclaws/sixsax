import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthContextValue, AuthProvider } from '../components/AuthContext';
import { AuthGate } from '../components/AuthGate';
import { Sidebar } from '../components/Sidebar';
import { isAllowlistedUser, OWNER_EMAIL } from '../lib/authConfig';
import { resetWorkspaceStore } from './helpers';

function makeAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'signed_out',
    user: null,
    workspace: null,
    error: null,
    busy: false,
    signInWithGoogle: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    clearError: vi.fn(),
    ...overrides,
  };
}

describe('AuthGate and LoginPage', () => {
  it('renders checking access state while loading without mounting workspace children', () => {
    render(
      <AuthProvider overrideValue={makeAuthValue({ status: 'loading' })}>
        <AuthGate>
          <div>Workspace Content</div>
        </AuthGate>
      </AuthProvider>
    );

    expect(screen.getByRole('status', { name: 'Checking session' })).toBeInTheDocument();
    expect(screen.getByText('Checking access...')).toBeInTheDocument();
    expect(screen.queryByText('Workspace Content')).not.toBeInTheDocument();
  });

  it('renders split login screen when signed out with Google button and disabled invite hint', () => {
    const signInWithGoogle = vi.fn().mockResolvedValue(undefined);
    render(
      <AuthProvider
        overrideValue={makeAuthValue({
          status: 'signed_out',
          signInWithGoogle,
        })}
      >
        <AuthGate>
          <div>Workspace Content</div>
        </AuthGate>
      </AuthProvider>
    );

    expect(screen.getByText('Sign in to Cadence')).toBeInTheDocument();
    expect(screen.getByText('Built for calm, keyboard-first focus.')).toBeInTheDocument();
    expect(screen.queryByText('Workspace Content')).not.toBeInTheDocument();

    const googleButton = screen.getByRole('button', { name: /Continue with Google/i });
    fireEvent.click(googleButton);
    expect(signInWithGoogle).toHaveBeenCalledTimes(1);

    const inviteButton = screen.getByRole('button', { name: /Invite teammates/i });
    expect(inviteButton).toBeDisabled();
    expect(inviteButton).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
  });

  it('shows inline error alert on sign-in failure', () => {
    render(
      <AuthProvider
        overrideValue={makeAuthValue({
          status: 'signed_out',
          error: 'Sign-in was canceled before finishing.',
        })}
      >
        <AuthGate>
          <div>Workspace Content</div>
        </AuthGate>
      </AuthProvider>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Sign-in was canceled before finishing.'
    );
  });

  it('blocks non-allowlisted accounts and allows switching accounts', () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    render(
      <AuthProvider
        overrideValue={makeAuthValue({
          status: 'unauthorized',
          user: {
            uid: 'other-uid',
            email: 'intruder@example.com',
            displayName: 'Other User',
            photoURL: null,
            emailVerified: true,
          },
          signOut,
        })}
      >
        <AuthGate>
          <div>Workspace Content</div>
        </AuthGate>
      </AuthProvider>
    );

    expect(screen.getByText('Access restricted')).toBeInTheDocument();
    expect(screen.getByText('intruder@example.com')).toBeInTheDocument();
    expect(screen.queryByText('Workspace Content')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Switch account/i }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('mounts workspace children when authorized and exposes account row with sign-out in Sidebar', () => {
    resetWorkspaceStore();
    const signOut = vi.fn().mockResolvedValue(undefined);

    render(
      <AuthProvider
        overrideValue={makeAuthValue({
          status: 'authorized',
          user: {
            uid: 'owner-uid',
            email: OWNER_EMAIL,
            displayName: 'G. Sutawirya',
            photoURL: null,
            emailVerified: true,
          },
          workspace: {
            id: 'personal',
            name: 'Personal',
            mode: 'solo',
            role: 'owner',
          },
          signOut,
        })}
      >
        <AuthGate>
          <Sidebar actions={[]} />
        </AuthGate>
      </AuthProvider>
    );

    expect(screen.getByText('G. Sutawirya')).toBeInTheDocument();
    expect(screen.getByText('Personal')).toBeInTheDocument();
    expect(screen.getByText('G')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('validates owner allowlist case-insensitively and requires verified email', () => {
    expect(isAllowlistedUser({ email: OWNER_EMAIL, emailVerified: true })).toBe(true);
    expect(
      isAllowlistedUser({ email: OWNER_EMAIL.toUpperCase(), emailVerified: true })
    ).toBe(true);
    expect(isAllowlistedUser({ email: OWNER_EMAIL, emailVerified: false })).toBe(false);
    expect(
      isAllowlistedUser({ email: 'other@example.com', emailVerified: true })
    ).toBe(false);
    expect(isAllowlistedUser({ email: null, emailVerified: true })).toBe(false);
  });
});
