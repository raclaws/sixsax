import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { CURATED_COLORS } from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import { isValidDomainKey, normalizeDomainKey } from '../store/storeHelpers';
import { DomainDef } from '../types/issue';
import { ProjectBadge, ProjectIconColorPopover } from './ui/ProjectIconPicker';
import { CompactSelect } from './ui/SharedPrimitives';

interface DomainManagerModalProps {
  onClose?: () => void;
  embedded?: boolean;
}

export const DomainManagerModal = observer(function DomainManagerModal({
  onClose,
  embedded = true,
}: DomainManagerModalProps) {
  const domains = workspaceStore.orderedDomains;

  // Create form state
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKey, setNewKey] = useState('');
  const [newKeyTouched, setNewKeyTouched] = useState(false);
  const [newColor, setNewColor] = useState(CURATED_COLORS[0]);
  const [newIcon, setNewIcon] = useState<string | null>('layers');
  const [newDescription, setNewDescription] = useState('');
  const [newIconPopoverOpen, setNewIconPopoverOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editKey, setEditKey] = useState('');
  const [editColor, setEditColor] = useState(CURATED_COLORS[0]);
  const [editIcon, setEditIcon] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState('');
  const [editIconPopoverId, setEditIconPopoverId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  // Reassign & Delete modal state
  const [deletingDomain, setDeletingDomain] = useState<DomainDef | null>(null);
  const [targetDomainId, setTargetDomainId] = useState<string>('');
  const [labelPolicy, setLabelPolicy] = useState<'promote' | 'move'>('promote');

  const suggestKey = (name: string) => {
    const cleaned = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    return cleaned.slice(0, 3);
  };

  const resetCreateForm = () => {
    setCreating(false);
    setNewName('');
    setNewKey('');
    setNewKeyTouched(false);
    setNewColor(CURATED_COLORS[Math.min(domains.length, CURATED_COLORS.length - 1)]);
    setNewIcon('layers');
    setNewDescription('');
    setNewIconPopoverOpen(false);
    setCreateError(null);
  };

  const validateKey = (raw: string, excludeId?: string): string | null => {
    const normalized = normalizeDomainKey(raw);
    if (!isValidDomainKey(normalized)) {
      return 'Key must be 2–5 letters or numbers (e.g. ENG, OPS).';
    }
    if (domains.some((d) => d.id !== excludeId && d.key === normalized)) {
      return `Key "${normalized}" is already used by another domain.`;
    }
    return null;
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError('Enter a domain name.');
      return;
    }
    const err = validateKey(newKey || trimmed);
    if (err) {
      setCreateError(err);
      return;
    }
    const created = workspaceStore.createDomain({
      name: trimmed,
      key: normalizeDomainKey(newKey || trimmed),
      color: newColor,
      icon: newIcon,
      description: newDescription,
    });
    if (created) {
      resetCreateForm();
    }
  };

  const beginEdit = (domain: DomainDef) => {
    setEditingId(domain.id);
    setEditName(domain.name);
    setEditKey(domain.key);
    setEditColor(domain.color);
    setEditIcon(domain.icon ?? 'layers');
    setEditDescription(domain.description ?? '');
    setEditError(null);
    setEditIconPopoverId(null);
    setCreating(false);
  };

  const commitEdit = (domain: DomainDef) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError('Name is required.');
      return;
    }
    const err = validateKey(editKey, domain.id);
    if (err) {
      setEditError(err);
      return;
    }
    const ok = workspaceStore.updateDomain(domain.id, {
      name: trimmed,
      key: normalizeDomainKey(editKey),
      color: editColor,
      icon: editIcon,
      description: editDescription,
    });
    if (ok) {
      setEditingId(null);
      setEditIconPopoverId(null);
      setEditError(null);
    }
  };

  const requestDelete = (domain: DomainDef) => {
    if (domains.length <= 1) return;
    const counts = workspaceStore.domainCounts(domain.id);
    const scopedLabelCount =
      workspaceStore.labels.filter((l) => l.domainId === domain.id).length +
      workspaceStore.labelGroups.filter((g) => g.domainId === domain.id).length;
    const isEmpty = counts.issues === 0 && counts.projects === 0 && scopedLabelCount === 0;
    if (isEmpty) {
      workspaceStore.deleteDomain(domain.id);
      return;
    }
    const fallback = domains.find((d) => d.id !== domain.id);
    setDeletingDomain(domain);
    setTargetDomainId(fallback?.id ?? '');
    setLabelPolicy('promote');
  };

  const confirmDelete = () => {
    if (!deletingDomain || !targetDomainId) return;
    const ok = workspaceStore.deleteDomain(deletingDomain.id, {
      targetDomainId,
      labelPolicy,
    });
    if (ok) {
      setDeletingDomain(null);
    }
  };

  const body = (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-start justify-between gap-3 shrink-0 bg-[#16161A]/60">
        <div>
          <h2 className="text-[13px] font-semibold text-zinc-100">Domains</h2>
          <p className="text-[11px] text-muted mt-0.5">
            Separate workflows, issue key prefixes, and scoped labels for distinct areas of work.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (creating) resetCreateForm();
              else {
                setCreating(true);
                setEditingId(null);
                setCreateError(null);
                setNewColor(CURATED_COLORS[domains.length % CURATED_COLORS.length]);
              }
            }}
            className="h-7 px-2.5 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New domain</span>
          </button>
          {!embedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close domains"
              className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
        {creating && (
          <form
            onSubmit={handleCreate}
            className="px-5 py-4 bg-[#141418] space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-zinc-200">
                Create domain
              </span>
              <span className="text-[11px] text-muted">
                Seeds 6 default issue workflow states
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNewIconPopoverOpen((v) => !v)}
                  aria-label="Choose domain icon and color"
                  className="h-8 w-8 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] hover:border-white/[0.18] flex items-center justify-center cursor-pointer"
                >
                  <ProjectBadge color={newColor} icon={newIcon} size="sm" />
                </button>
                {newIconPopoverOpen && (
                  <div className="absolute left-0 top-9 z-50">
                    <ProjectIconColorPopover
                      color={newColor}
                      icon={newIcon}
                      onChangeColor={setNewColor}
                      onChangeIcon={setNewIcon}
                      onClose={() => setNewIconPopoverOpen(false)}
                    />
                  </div>
                )}
              </div>
              <input
                type="text"
                autoFocus
                value={newName}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewName(val);
                  if (!newKeyTouched) setNewKey(suggestKey(val));
                  setCreateError(null);
                }}
                placeholder="Domain name (e.g. Operations)"
                aria-label="New domain name"
                className="flex-1 min-w-[160px] h-8 px-2.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
              />
              <input
                type="text"
                value={newKey}
                onChange={(e) => {
                  setNewKeyTouched(true);
                  setNewKey(normalizeDomainKey(e.target.value).slice(0, 5));
                  setCreateError(null);
                }}
                placeholder="KEY"
                maxLength={5}
                aria-label="New domain key"
                className="w-[84px] h-8 px-2.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[12px] font-mono uppercase text-zinc-100 placeholder:text-muted focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Description (optional)"
              aria-label="New domain description"
              className="w-full h-8 px-2.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-200 placeholder:text-muted focus:outline-none"
            />
            {createError && (
              <div className="text-[11px] text-red-300">{createError}</div>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={resetCreateForm}
                className="h-7 px-2.5 rounded-[5px] text-[11px] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-7 px-3 rounded-[5px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[11px] font-medium text-white cursor-pointer"
              >
                Create domain
              </button>
            </div>
          </form>
        )}

        {domains.map((domain, idx) => {
          const isEditing = editingId === domain.id;
          const counts = workspaceStore.domainCounts(domain.id);
          const isOnlyDomain = domains.length <= 1;
          const keyChanged =
            isEditing && normalizeDomainKey(editKey) !== domain.key;

          return (
            <div
              key={domain.id}
              className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
            >
              {isEditing ? (
                <div className="flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setEditIconPopoverId((curr) =>
                            curr === domain.id ? null : domain.id
                          )
                        }
                        aria-label={`Change icon and color for ${domain.name}`}
                        className="h-8 w-8 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] hover:border-white/[0.18] flex items-center justify-center cursor-pointer"
                      >
                        <ProjectBadge color={editColor} icon={editIcon} size="sm" />
                      </button>
                      {editIconPopoverId === domain.id && (
                        <div className="absolute left-0 top-9 z-50">
                          <ProjectIconColorPopover
                            color={editColor}
                            icon={editIcon}
                            onChangeColor={setEditColor}
                            onChangeIcon={setEditIcon}
                            onClose={() => setEditIconPopoverId(null)}
                          />
                        </div>
                      )}
                    </div>
                    <input
                      type="text"
                      autoFocus
                      value={editName}
                      onChange={(e) => {
                        setEditName(e.target.value);
                        setEditError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitEdit(domain);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingId(null);
                        }
                      }}
                      aria-label={`Edit name for ${domain.name}`}
                      className="flex-1 min-w-[140px] h-8 px-2.5 rounded-[6px] bg-[#0E0E10] border border-[#5E6AD2]/70 text-[12px] text-zinc-100 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editKey}
                      maxLength={5}
                      onChange={(e) => {
                        setEditKey(normalizeDomainKey(e.target.value).slice(0, 5));
                        setEditError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitEdit(domain);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingId(null);
                        }
                      }}
                      aria-label={`Edit key for ${domain.name}`}
                      className="w-[84px] h-8 px-2.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[12px] font-mono uppercase text-zinc-100 focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Description (optional)"
                    aria-label={`Edit description for ${domain.name}`}
                    className="w-full h-7 px-2.5 rounded-[5px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-200 placeholder:text-muted focus:outline-none"
                  />
                  {keyChanged && counts.issues > 0 && (
                    <div className="text-[11px] text-amber-300">
                      Renaming key {domain.key} → {normalizeDomainKey(editKey) || '?'} updates identifiers on {counts.issues}{' '}
                      {counts.issues === 1 ? 'issue' : 'issues'}. Old keys remain searchable.
                    </div>
                  )}
                  {editError && (
                    <div className="text-[11px] text-red-300">{editError}</div>
                  )}
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditIconPopoverId(null);
                        setEditError(null);
                      }}
                      className="h-7 px-2.5 rounded-[5px] text-[11px] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => commitEdit(domain)}
                      className="h-7 px-2.5 rounded-[5px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[11px] font-medium text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Save</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start gap-3 min-w-0">
                    <ProjectBadge
                      color={domain.color}
                      icon={domain.icon}
                      fallbackKey={domain.id}
                      size="md"
                      className="mt-0.5 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[13px] font-medium text-zinc-100 truncate">
                          {domain.name}
                        </span>
                        <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                          {domain.key}
                        </span>
                        {domain.isDefault && (
                          <span className="text-[11px] text-[#7C86E8] shrink-0">
                            · Default
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted mt-0.5 truncate">
                        <span className="font-mono tabular-nums">
                          {counts.issues} {counts.issues === 1 ? 'issue' : 'issues'}
                        </span>
                        {' · '}
                        <span className="font-mono tabular-nums">
                          {counts.projects} {counts.projects === 1 ? 'project' : 'projects'}
                        </span>
                        {domain.description ? ` · ${domain.description}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!domain.isDefault && (
                      <button
                        type="button"
                        onClick={() => workspaceStore.setDefaultDomain(domain.id)}
                        className="h-6 px-2 rounded-[4px] bg-white/[0.04] hover:bg-white/[0.09] text-[11px] text-zinc-300 cursor-pointer whitespace-nowrap"
                      >
                        Set default
                      </button>
                    )}
                    {domains.length > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => workspaceStore.moveDomain(domain.id, 'up')}
                          aria-label={`Move ${domain.name} up`}
                          title="Move up"
                          className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === domains.length - 1}
                          onClick={() => workspaceStore.moveDomain(domain.id, 'down')}
                          aria-label={`Move ${domain.name} down`}
                          title="Move down"
                          className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => beginEdit(domain)}
                      aria-label={`Edit ${domain.name}`}
                      title={`Edit ${domain.name}`}
                      className="p-1.5 rounded-[5px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isOnlyDomain}
                      onClick={() => requestDelete(domain)}
                      aria-label={`Delete ${domain.name}`}
                      title={
                        isOnlyDomain
                          ? 'At least one domain is required'
                          : `Delete ${domain.name}`
                      }
                      className="p-1.5 rounded-[5px] text-muted hover:text-red-300 hover:bg-red-500/10 disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Reassign & Delete Dialog */}
      {deletingDomain && (() => {
        const counts = workspaceStore.domainCounts(deletingDomain.id);
        const scopedLabelsCount = workspaceStore.labels.filter(
          (l) => l.domainId === deletingDomain.id
        ).length;
        const scopedGroupsCount = workspaceStore.labelGroups.filter(
          (g) => g.domainId === deletingDomain.id
        ).length;
        const otherDomains = domains.filter((d) => d.id !== deletingDomain.id);

        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setDeletingDomain(null);
            }}
          >
            <div
              role="dialog"
              aria-label={`Delete domain ${deletingDomain.name}`}
              className="w-full max-w-[440px] rounded-[10px] bg-[#1C1C21] border border-white/[0.12] cadence-overlay cadence-overlay-in overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-[13px] font-semibold text-zinc-100">
                  Reassign &amp; delete {deletingDomain.name}
                </span>
              </div>
              <div className="p-4 space-y-3.5 text-[12px] text-zinc-300">
                <p className="text-muted leading-relaxed">
                  Moving{' '}
                  <span className="text-zinc-200 font-mono tabular-nums">
                    {counts.issues} {counts.issues === 1 ? 'issue' : 'issues'}
                  </span>{' '}
                  and{' '}
                  <span className="text-zinc-200 font-mono tabular-nums">
                    {counts.projects} {counts.projects === 1 ? 'project' : 'projects'}
                  </span>{' '}
                  to another domain automatically maps issue statuses by category.
                  {deletingDomain.isDefault && ' Default domain status will transfer to the target domain.'}
                </p>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-zinc-400 block">
                    Target domain
                  </label>
                  <CompactSelect
                    ariaLabel="Target domain for reassignment"
                    value={targetDomainId}
                    onChange={setTargetDomainId}
                    buttonClassName="w-full h-8 justify-between"
                    options={otherDomains.map((d) => ({
                      value: d.id,
                      label: `${d.name} (${d.key})`,
                    }))}
                  />
                </div>

                {(scopedLabelsCount > 0 || scopedGroupsCount > 0) && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-zinc-400 block">
                      Domain-scoped labels ({scopedLabelsCount} labels, {scopedGroupsCount} groups)
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLabelPolicy('promote')}
                        className={`h-8 px-2.5 rounded-[6px] border text-[11px] font-medium cursor-pointer ${
                          labelPolicy === 'promote'
                            ? 'bg-white/[0.09] border-[#5E6AD2]/70 text-zinc-100'
                            : 'bg-[#141418] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Promote to shared
                      </button>
                      <button
                        type="button"
                        onClick={() => setLabelPolicy('move')}
                        className={`h-8 px-2.5 rounded-[6px] border text-[11px] font-medium cursor-pointer ${
                          labelPolicy === 'move'
                            ? 'bg-white/[0.09] border-[#5E6AD2]/70 text-zinc-100'
                            : 'bg-[#141418] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Move to target
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="px-4 py-3 border-t border-white/[0.06] bg-[#16161A] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingDomain(null)}
                  className="h-7 px-3 rounded-[5px] text-[12px] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!targetDomainId}
                  onClick={confirmDelete}
                  className="h-7 px-3 rounded-[5px] bg-red-500/80 hover:bg-red-500 disabled:opacity-40 text-[12px] font-medium text-white cursor-pointer"
                >
                  Reassign &amp; delete
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );

  if (embedded) return body;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div className="w-full max-w-[600px] mx-4 rounded-[10px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden flex flex-col max-h-[82vh]">
        {body}
      </div>
    </div>
  );
});
