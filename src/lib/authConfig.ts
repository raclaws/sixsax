import { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

/** Solo-mode owner allowlist (enforced identically inside firestore.rules). */
export const OWNER_EMAIL = 'gsutawirya@gmail.com';
export const DEFAULT_WORKSPACE_ID = 'personal';
export const DEFAULT_WORKSPACE_NAME = 'Personal';

/** Blueprint length/pattern limits kept verbatim in sync with firebase-blueprint.json */
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const MAX_DISPLAY_NAME = 120;
const MAX_PHOTO_URL = 500;
const MAX_EMAIL_LEN = 254;

export type WorkspaceRole = 'owner' | 'admin' | 'member';
export type WorkspaceMode = 'solo' | 'team';

export interface ActiveWorkspaceContext {
  id: string;
  name: string;
  mode: WorkspaceMode;
  role: WorkspaceRole;
}

function clampString(value: string | null | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

export function isAllowlistedUser(user: {
  email: string | null;
  emailVerified: boolean;
}): boolean {
  return Boolean(
    user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === OWNER_EMAIL.toLowerCase()
  );
}

/**
 * Verifies workspace access with minimal Firestore reads (1-2 getDocs on sign-in)
 * and atomically bootstraps the owner's private profile, personal workspace, and
 * owner membership document on first login.
 */
export async function resolveUserWorkspaceAccess(
  user: User
): Promise<{ allowed: true; workspace: ActiveWorkspaceContext } | { allowed: false }> {
  if (!user.emailVerified || !user.email || !SAFE_ID_REGEX.test(user.uid)) {
    return { allowed: false };
  }

  const email = clampString(user.email, MAX_EMAIL_LEN);
  const displayName = clampString(user.displayName, MAX_DISPLAY_NAME);
  const photoURL = clampString(user.photoURL, MAX_PHOTO_URL);

  const memberPath = `workspaces/${DEFAULT_WORKSPACE_ID}/members/${user.uid}`;
  const workspacePath = `workspaces/${DEFAULT_WORKSPACE_ID}`;
  const profilePath = `users/${user.uid}/private/info`;

  // Allowlisted solo owner: bootstrap atomically if first login
  if (isAllowlistedUser(user)) {
    try {
      const wsSnap = await getDoc(doc(db, workspacePath));
      if (!wsSnap.exists()) {
        const batch = writeBatch(db);
        batch.set(doc(db, workspacePath), {
          id: DEFAULT_WORKSPACE_ID,
          name: DEFAULT_WORKSPACE_NAME,
          mode: 'solo',
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, memberPath), {
          uid: user.uid,
          role: 'owner',
          status: 'active',
          addedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, workspacePath);
    }

    try {
      const profileSnap = await getDoc(doc(db, profilePath));
      if (!profileSnap.exists()) {
        await setDoc(doc(db, profilePath), {
          uid: user.uid,
          email,
          displayName,
          photoURL,
          defaultWorkspaceId: DEFAULT_WORKSPACE_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existing = profileSnap.data();
        if (existing.displayName !== displayName || existing.photoURL !== photoURL) {
          await updateDoc(doc(db, profilePath), {
            displayName,
            photoURL,
            defaultWorkspaceId: existing.defaultWorkspaceId || DEFAULT_WORKSPACE_ID,
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, profilePath);
    }

    return {
      allowed: true,
      workspace: {
        id: DEFAULT_WORKSPACE_ID,
        name: DEFAULT_WORKSPACE_NAME,
        mode: 'solo',
        role: 'owner',
      },
    };
  }

  // Future multi-user path: non-owner accounts must hold an active member record
  try {
    const memberSnap = await getDoc(doc(db, memberPath));
    if (memberSnap.exists() && memberSnap.data().status === 'active') {
      const wsSnap = await getDoc(doc(db, workspacePath));
      const data = wsSnap.exists() ? wsSnap.data() : null;
      return {
        allowed: true,
        workspace: {
          id: DEFAULT_WORKSPACE_ID,
          name: (data?.name as string) || DEFAULT_WORKSPACE_NAME,
          mode: (data?.mode as WorkspaceMode) || 'team',
          role: (memberSnap.data().role as WorkspaceRole) || 'member',
        },
      };
    }
  } catch {
    // Expected permission denial for non-allowlisted accounts in solo mode
    return { allowed: false };
  }

  return { allowed: false };
}
