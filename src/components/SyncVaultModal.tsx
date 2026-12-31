import { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Download,
  ExternalLink,
  FolderGit2,
  FolderOpen,
  RefreshCw,
  ShieldCheck,
  Unplug,
  Upload,
  X,
} from 'lucide-react';
import {
  isFileSystemSyncSupported,
  isRunningInIframe,
  isWebCryptoSupported,
} from '../store/syncEngine';
import { workspaceStore } from '../store/workspaceStore';

interface SyncVaultModalProps {
  onClose: () => void;
  embedded?: boolean;
}

function formatSyncTimestamp(ts: number | null): string {
  if (!ts) return 'Never';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(ts);
  } catch {
    return new Date(ts).toLocaleTimeString();
  }
}

export const SyncVaultModal = observer(function SyncVaultModal({
  onClose,
  embedded = false,
}: SyncVaultModalProps) {
  const [passphrase, setPassphrase] = useState('');
  const [rememberInSession, setRememberInSession] = useState(
    workspaceStore.hasVaultPassphrase
  );
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const vaultFileInputRef = useRef<HTMLInputElement>(null);

  const fsSupported = isFileSystemSyncSupported();
  const inIframe = isRunningInIframe();
  const cryptoSupported = isWebCryptoSupported();
  const isBusy = workspaceStore.syncStatus === 'syncing' || vaultBusy;

  useEffect(() => {
    if (embedded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, embedded]);

  const handleToggleRememberPassphrase = (checked: boolean) => {
    setRememberInSession(checked);
    if (!checked) {
      workspaceStore.setVaultPassphrase(null);
    } else if (passphrase.trim().length >= 4) {
      workspaceStore.setVaultPassphrase(passphrase.trim());
    }
  };

  const handlePassphraseChange = (val: string) => {
    setPassphrase(val);
    setVaultError(null);
    if (rememberInSession) {
      workspaceStore.setVaultPassphrase(val.trim().length >= 4 ? val.trim() : null);
    }
  };

  const handleExportVault = async () => {
    setVaultError(null);
    if (!passphrase.trim() || passphrase.trim().length < 4) {
      setVaultError('Enter a passphrase of at least 4 characters.');
      return;
    }
    setVaultBusy(true);
    try {
      if (rememberInSession) {
        workspaceStore.setVaultPassphrase(passphrase.trim());
      }
      const envelope = await workspaceStore.exportEncryptedVault(passphrase.trim());
      const blob = new Blob([JSON.stringify(envelope, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cadence-vault-${new Date().toISOString().slice(0, 10)}.cadence-vault.json`;
      a.click();
      URL.revokeObjectURL(url);
      workspaceStore.showToast('Exported AES-256-GCM encrypted vault', false);
    } catch (err) {
      setVaultError(
        err instanceof Error && err.message
          ? err.message
          : 'Failed to encrypt workspace vault'
      );
    } finally {
      setVaultBusy(false);
    }
  };

  const handleTriggerImport = (mode: 'merge' | 'replace') => {
    setVaultError(null);
    if (!passphrase.trim()) {
      setVaultError('Enter the vault passphrase before selecting a vault file.');
      return;
    }
    setImportMode(mode);
    vaultFileInputRef.current?.click();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setVaultError(null);
    setVaultBusy(true);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      await workspaceStore.importEncryptedVault(parsed, passphrase.trim(), importMode);
      if (rememberInSession && passphrase.trim().length >= 4) {
        workspaceStore.setVaultPassphrase(passphrase.trim());
      }
    } catch (err) {
      setVaultError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not decrypt or parse vault file'
      );
    } finally {
      setVaultBusy(false);
    }
  };

  const standaloneHref =
    typeof window !== 'undefined' ? window.location.href : '#';

  const bodyContent = (
    <>
      {!embedded && (
        <div className="px-4 h-11 flex items-center justify-between border-b border-white/[0.06] shrink-0">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-[#8A94F0]" />
            <span className="text-[13px] font-medium text-zinc-100">
              Local-First Sync &amp; Encrypted Vault
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

        <input
          ref={vaultFileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportFile}
          className="hidden"
          aria-hidden="true"
        />

        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Section 1: Local Git-Ready Folder Sync */}
          <section className="rounded-[8px] bg-[#16161A] border border-white/[0.07] p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[12px] font-medium text-zinc-100 flex items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5 text-[#8A94F0]" />
                  <span>Local Git-Ready Folder</span>
                </div>
                <p className="mt-1 text-[11px] leading-[1.45] text-zinc-400">
                  Syncs <code className="font-mono text-zinc-300">cadence-workspace.json</code> and
                  per-issue <code className="font-mono text-zinc-300">issues/*.md</code> files
                  directly to disk for Git, iCloud, or Dropbox without leaving your browser.
                </p>
              </div>
            </div>

            {inIframe && (
              <div className="rounded-[6px] bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                <span>
                  Embedded previews often block local folder access. Open in a standalone tab if folder picking is blocked.
                </span>
                <a
                  href={standaloneHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 shrink-0 font-medium text-amber-100 underline underline-offset-2 hover:text-white"
                >
                  <span>Open tab</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            {!fsSupported ? (
              <div className="rounded-[6px] bg-white/[0.03] border border-white/[0.06] px-3 py-2 text-[11px] text-zinc-400">
                Direct folder sync requires a Chromium desktop browser (File System Access API). Use the Encrypted Vault below on this browser.
              </div>
            ) : !workspaceStore.connectedFolderName ? (
              <div className="flex items-center justify-between gap-3 pt-0.5">
                <span className="text-[11px] text-muted">
                  No local folder connected.
                </span>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void workspaceStore.connectSyncFolder()}
                  className="h-7 px-3 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] disabled:opacity-50 text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Connect Local Folder...</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3 rounded-[6px] bg-[#0E0E10] border border-white/[0.07] px-3 py-2 text-[11px]">
                  <div className="min-w-0">
                    <div className="text-zinc-200 font-medium truncate">
                      {workspaceStore.connectedFolderName}
                    </div>
                    <div className="text-muted mt-0.5">
                      Last synced: {formatSyncTimestamp(workspaceStore.lastSyncedAt)}
                      {workspaceStore.hasVaultPassphrase ? ' · includes .cadence-vault.json' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void workspaceStore.disconnectSyncFolder()}
                    className="h-6 px-2 rounded-[5px] text-zinc-400 hover:text-red-300 hover:bg-red-500/10 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Unplug className="w-3 h-3" />
                    <span>Disconnect</span>
                  </button>
                </div>

                {workspaceStore.lastSyncError && (
                  <div className="rounded-[6px] bg-red-500/10 border border-red-500/25 px-3 py-1.5 text-[11px] text-red-300 flex items-center justify-between gap-2">
                    <span className="truncate">{workspaceStore.lastSyncError}</span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void workspaceStore.reconnectSavedFolder()}
                      className="shrink-0 font-medium text-red-200 underline underline-offset-2 hover:text-white cursor-pointer"
                    >
                      Reconnect
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={workspaceStore.folderAutoSync}
                      onChange={(e) =>
                        workspaceStore.setFolderAutoSync(e.target.checked)
                      }
                      className="rounded border-white/20 bg-[#0E0E10] accent-[#5E6AD2]"
                    />
                    <span>Auto-sync edits to folder (1.2s debounce)</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void workspaceStore.pullAndMergeFolderSync()}
                      className="h-7 px-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3 h-3 text-zinc-400" />
                      <span>Pull &amp; Merge</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void workspaceStore.pushFolderSync(false)}
                      className="h-7 px-2.5 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[11px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${
                          workspaceStore.syncStatus === 'syncing' ? 'animate-spin' : ''
                        }`}
                      />
                      <span>Push Now</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Section 2: End-to-End Encrypted Vault */}
          <section className="rounded-[8px] bg-[#16161A] border border-white/[0.07] p-3.5 space-y-3">
            <div>
              <div className="text-[12px] font-medium text-zinc-100 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>End-to-End Encrypted Vault (.cadence-vault.json)</span>
              </div>
              <p className="mt-1 text-[11px] leading-[1.45] text-zinc-400">
                Zero-knowledge snapshot encrypted locally with{' '}
                <code className="font-mono text-zinc-300">PBKDF2-SHA256</code> (210k) and{' '}
                <code className="font-mono text-zinc-300">AES-256-GCM</code>. Safe to commit to a
                public repo or transfer between browsers.
              </p>
            </div>

            {!cryptoSupported ? (
              <div className="rounded-[6px] bg-white/[0.03] border border-white/[0.06] px-3 py-2 text-[11px] text-zinc-400">
                Web Crypto API requires a secure HTTPS or localhost origin.
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="vault-passphrase-input"
                    className="block text-[11px] font-medium text-zinc-400"
                  >
                    Vault passphrase
                  </label>
                  <input
                    id="vault-passphrase-input"
                    type="password"
                    value={passphrase}
                    onChange={(e) => handlePassphraseChange(e.target.value)}
                    placeholder="Enter passphrase (min 4 chars)..."
                    autoComplete="off"
                    className="w-full h-8 px-2.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.09] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-[11px] text-zinc-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberInSession}
                    onChange={(e) => handleToggleRememberPassphrase(e.target.checked)}
                    className="rounded border-white/20 bg-[#0E0E10] accent-[#5E6AD2]"
                  />
                  <span>
                    Keep passphrase in memory for folder <code className="font-mono text-zinc-300">.cadence-vault.json</code> sync
                  </span>
                </label>

                {vaultError && (
                  <div className="rounded-[6px] bg-red-500/10 border border-red-500/25 px-2.5 py-1.5 text-[11px] text-red-300">
                    {vaultError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleExportVault()}
                    className="h-7 px-3 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] disabled:opacity-50 text-[11px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Export Encrypted Vault</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleTriggerImport('merge')}
                    className="h-7 px-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3 h-3 text-zinc-400" />
                    <span>Import &amp; Merge</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleTriggerImport('replace')}
                    className="h-7 px-2.5 rounded-[6px] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] text-[11px] text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <span>Import &amp; Replace</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
    </>
  );

  if (embedded) {
    return <div className="flex flex-col flex-1 min-h-0">{bodyContent}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] bg-black/60"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Sync & Encrypted Vault"
        className="w-full max-w-[540px] mx-4 rounded-[10px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden flex flex-col max-h-[80vh]"
      >
        {bodyContent}
      </div>
    </div>
  );
});
