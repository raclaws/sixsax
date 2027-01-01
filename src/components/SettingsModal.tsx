import { useEffect } from 'react';
import { observer } from 'mobx-react-lite';
import {
  CircleDot,
  Download,
  FileText,
  FolderGit2,
  Layers,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { workspaceStore } from '../store/workspaceStore';
import { DomainManagerModal } from './DomainManagerModal';
import { LabelManagerModal } from './LabelManagerModal';
import { StatusManagerModal } from './StatusManagerModal';
import { SyncVaultModal } from './SyncVaultModal';
import { TemplatesManagerModal } from './TemplatesManagerModal';

interface SettingsModalProps {
  onClose: () => void;
  onExportBackup: () => void;
  onTriggerImport: () => void;
}

const TABS: {
  id: 'domains' | 'statuses' | 'labels' | 'templates' | 'sync';
  label: string;
  icon: typeof CircleDot;
}[] = [
  { id: 'domains', label: 'Domains', icon: Layers },
  { id: 'statuses', label: 'Statuses', icon: CircleDot },
  { id: 'labels', label: 'Labels', icon: Tag },
  { id: 'templates', label: 'Templates', icon: FileText },
  { id: 'sync', label: 'Data & Sync', icon: FolderGit2 },
];

export const SettingsModal = observer(function SettingsModal({
  onClose,
  onExportBackup,
  onTriggerImport,
}: SettingsModalProps) {
  const activeTab = workspaceStore.settingsTab;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[7vh] bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Settings"
        className="w-full max-w-[920px] h-[82vh] mx-4 rounded-[12px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden flex flex-col"
      >
        <div className="px-4 h-12 border-b border-white/[0.06] flex items-center justify-between shrink-0">
          <span className="text-[13px] font-semibold text-zinc-100">
            Settings
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-[5px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex min-h-0">
          {/* Left Settings Nav */}
          <nav
            aria-label="Settings sections"
            className="w-[180px] shrink-0 border-r border-white/[0.06] bg-[#16161A] p-2 space-y-0.5"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => workspaceStore.setSettingsTab(tab.id)}
                  className={`w-full h-8 px-2.5 rounded-[6px] flex items-center justify-between gap-2 text-[12px] cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-white/[0.09] text-zinc-100 font-medium'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-[#7C86E8]' : 'text-muted'
                      }`}
                    />
                    <span className="truncate">{tab.label}</span>
                  </span>
                  {tab.id === 'sync' && workspaceStore.connectedFolderName && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[#7C86E8] shrink-0"
                      title={`Connected: ${workspaceStore.connectedFolderName}`}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Settings Content */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            {activeTab === 'domains' && (
              <DomainManagerModal embedded onClose={onClose} />
            )}

            {activeTab === 'statuses' && (
              <StatusManagerModal embedded onClose={onClose} />
            )}

            {activeTab === 'labels' && (
              <div className="flex-1 overflow-y-auto">
                <LabelManagerModal embedded onClose={onClose} />
              </div>
            )}

            {activeTab === 'templates' && (
              <TemplatesManagerModal embedded onClose={onClose} />
            )}

            {activeTab === 'sync' && (
              <div className="flex-1 overflow-y-auto flex flex-col">
                <div className="px-5 py-3.5 border-b border-white/[0.06] bg-[#16161A]/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div>
                    <div className="text-[12px] font-medium text-zinc-100">
                      JSON Workspace Backup
                    </div>
                    <div className="text-[11px] text-muted mt-0.5">
                      Export or restore all issues, projects, statuses, labels, views, and templates.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onExportBackup}
                      className="h-7 px-3 rounded-[6px] bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.09] text-[12px] text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-muted" />
                      <span>Export JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={onTriggerImport}
                      className="h-7 px-3 rounded-[6px] bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.09] text-[12px] text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-muted" />
                      <span>Import JSON</span>
                    </button>
                  </div>
                </div>
                <SyncVaultModal embedded onClose={onClose} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
