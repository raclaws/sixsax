import { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CURATED_COLORS,
  PROJECT_STATUS_CATEGORY_META,
  PROJECT_STATUS_CATEGORY_ORDER,
  STATUS_CATEGORY_META,
  STATUS_CATEGORY_ORDER,
} from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import {
  ProjectStatusCategory,
  StatusCategory,
  StatusMoveOrdering,
} from '../types/issue';
import { ProjectStatusIcon, StatusIcon } from './Icons';
import { CompactSelect } from './ui/SharedPrimitives';

interface StatusManagerModalProps {
  onClose: () => void;
  embedded?: boolean;
  initialScope?: 'issue' | 'project';
}

const ORDERING_OPTIONS: { value: StatusMoveOrdering; label: string }[] = [
  { value: 'first', label: 'First' },
  { value: 'last', label: 'Last' },
  { value: 'none', label: 'No action' },
];

const STATUS_SWATCH_COLORS = [
  '#8B8E98',
  '#EF4444',
  '#F97316',
  '#EAB308',
  '#22C55E',
  '#06B6D4',
  '#3B82F6',
  '#5E6AD2',
  '#EC4899',
];

function StatusColorPillPopover({
  value,
  onSelect,
  onClose,
  label,
}: {
  value: string;
  onSelect: (color: string) => void;
  onClose: () => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  const normalized = value.toLowerCase();

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Color picker for ${label}`}
      onClick={(e) => e.stopPropagation()}
      className="flex items-center gap-1.5 px-2.5 h-9 rounded-full bg-[#1C1C21] border border-white/[0.14] cadence-overlay cadence-overlay-in whitespace-nowrap"
    >
      {STATUS_SWATCH_COLORS.map((hex) => {
        const selected = normalized === hex.toLowerCase();
        return (
          <button
            key={hex}
            type="button"
            title={hex}
            aria-label={`Set color ${hex}`}
            onClick={() => {
              onSelect(hex);
              onClose();
            }}
            className={`w-4 h-4 rounded-full cursor-pointer transition-transform hover:scale-110 shrink-0 ${
              selected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#1C1C21]' : ''
            }`}
            style={{ backgroundColor: hex }}
          />
        );
      })}
      <span className="w-px h-4 bg-white/[0.12] mx-0.5 shrink-0" aria-hidden="true" />
      <label
        title="Custom color"
        aria-label="Choose custom color"
        className="relative w-4 h-4 rounded-full cursor-pointer shrink-0 overflow-hidden ring-1 ring-white/20 hover:scale-110 transition-transform"
        style={{
          background:
            'conic-gradient(from 0deg, #ff4d4d, #f9cb28, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899, #ff4d4d)',
        }}
      >
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#5e6ad2'}
          onChange={(e) => onSelect(e.target.value)}
          aria-label={`Custom color for ${label}`}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </label>
    </div>
  );
}

export const StatusManagerModal = observer(function StatusManagerModal({
  onClose,
  embedded = false,
  initialScope = 'issue',
}: StatusManagerModalProps) {
  const [scope, setScope] = useState<'issue' | 'project'>(initialScope);
  const domains = workspaceStore.orderedDomains;
  const [selectedDomainId, setSelectedDomainId] = useState<string>(
    workspaceStore.effectiveDomainId || workspaceStore.defaultDomainId
  );
  const effectiveSelectedDomainId = domains.some((d) => d.id === selectedDomainId)
    ? selectedDomainId
    : workspaceStore.defaultDomainId;
  const [addingCategory, setAddingCategory] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newColor, setNewColor] = useState(CURATED_COLORS[0]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editColor, setEditColor] = useState(CURATED_COLORS[0]);
  const [colorPopoverTargetId, setColorPopoverTargetId] = useState<string | null>(null);

  const issueCountByStatus = workspaceStore.issueCountByStatus;
  const projectCountByStatus = workspaceStore.projectCountByStatus;

  const switchScope = (next: 'issue' | 'project') => {
    setScope(next);
    setAddingCategory(null);
    setEditingId(null);
    setColorPopoverTargetId(null);
  };

  const beginAdd = (cat: string, defaultColor: string) => {
    setAddingCategory(cat);
    setNewName('');
    setNewDescription('');
    setNewColor(defaultColor);
    setEditingId(null);
  };

  const submitAdd = (e: React.FormEvent, cat: string) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created =
      scope === 'issue'
        ? workspaceStore.createWorkflowState({
            name: newName,
            category: cat as StatusCategory,
            domainId: effectiveSelectedDomainId,
            color: newColor,
            description: newDescription,
          })
        : workspaceStore.createProjectStatus({
            name: newName,
            category: cat as ProjectStatusCategory,
            color: newColor,
            description: newDescription,
          });
    if (created) {
      setNewName('');
      setNewDescription('');
      setAddingCategory(null);
    }
  };

  const beginEdit = (
    id: string,
    name: string,
    color: string,
    description?: string
  ) => {
    setEditingId(id);
    setEditName(name);
    setEditColor(color);
    setEditDescription(description ?? '');
    setAddingCategory(null);
  };

  const commitEdit = () => {
    if (!editingId) return;
    if (scope === 'issue') {
      workspaceStore.updateWorkflowState(editingId, {
        name: editName,
        color: editColor,
        description: editDescription,
      });
    } else {
      workspaceStore.updateProjectStatus(editingId, {
        name: editName,
        color: editColor,
        description: editDescription,
      });
    }
    setEditingId(null);
  };

  const categories =
    scope === 'issue'
      ? STATUS_CATEGORY_ORDER.map((cat) => ({
          id: cat,
          meta: STATUS_CATEGORY_META[cat],
          states: workspaceStore.workflowStatesByCategory(cat, effectiveSelectedDomainId),
          canSetDefault: cat === 'backlog' || cat === 'unstarted' || cat === 'started',
        }))
      : PROJECT_STATUS_CATEGORY_ORDER.map((cat) => ({
          id: cat,
          meta: PROJECT_STATUS_CATEGORY_META[cat],
          states: workspaceStore.projectStatusesByCategory(cat),
          canSetDefault: true,
        }));

  const body = (
    <div
      role={embedded ? undefined : 'dialog'}
      aria-label={embedded ? undefined : 'Issue statuses'}
      className={
        embedded
          ? 'flex-1 flex flex-col min-h-0'
          : 'w-full max-w-[600px] mx-4 rounded-[10px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden flex flex-col max-h-[82vh]'
      }
    >
      <div className="px-4 py-3 flex items-start justify-between gap-3 border-b border-white/[0.06] shrink-0">
        <div className="space-y-2">
          <div>
            <h2 className="text-[13px] font-semibold text-zinc-100">
              {scope === 'issue' ? 'Issue statuses' : 'Project statuses'}
            </h2>
            <p className="text-[11px] text-muted mt-0.5">
              {scope === 'issue'
                ? 'Issue statuses define the workflow that issues go through from start to completion.'
                : 'Project statuses track each project across your portfolio lifecycle.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Status entity type"
              className="inline-flex items-center p-0.5 rounded-[6px] bg-[#131316] border border-white/[0.07]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'issue'}
                onClick={() => switchScope('issue')}
                className={`h-6 px-2.5 rounded-[4px] text-[11px] font-medium cursor-pointer ${
                  scope === 'issue'
                    ? 'bg-white/[0.1] text-zinc-100'
                    : 'text-muted hover:text-zinc-300'
                }`}
              >
                Issues ({workspaceStore.workflowStatesForDomain(effectiveSelectedDomainId).length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'project'}
                onClick={() => switchScope('project')}
                className={`h-6 px-2.5 rounded-[4px] text-[11px] font-medium cursor-pointer ${
                  scope === 'project'
                    ? 'bg-white/[0.1] text-zinc-100'
                    : 'text-muted hover:text-zinc-300'
                }`}
              >
                Projects ({workspaceStore.projectStatuses.length})
              </button>
            </div>
            {scope === 'issue' && domains.length > 1 && (
              <CompactSelect
                ariaLabel="Filter issue statuses by domain"
                value={effectiveSelectedDomainId}
                onChange={(next) => {
                  setSelectedDomainId(next);
                  setAddingCategory(null);
                  setEditingId(null);
                }}
                buttonClassName="h-7 text-[11px]"
                options={domains.map((d) => ({
                  value: d.id,
                  label: `${d.name} (${d.key})`,
                }))}
              />
            )}
            {scope === 'project' && (
              <span className="text-[11px] text-muted">
                Workspace-wide
              </span>
            )}
          </div>
        </div>
        {!embedded && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close issue statuses"
            className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
        {categories.map(({ id: cat, meta, states: catStates, canSetDefault }) => {
          const isAdding = addingCategory === cat;

          return (
            <section key={cat} className="bg-[#16161A]/40">
              <div className="px-4 h-8 flex items-center justify-between bg-[#16161A] border-b border-white/[0.05]">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-zinc-300">
                    {meta.label}
                  </span>
                  <span className="text-[11px] text-muted hidden sm:inline">
                    {meta.description}
                  </span>
                </div>
                {meta.allowAdd && (
                  <button
                    type="button"
                    onClick={() =>
                      isAdding
                        ? setAddingCategory(null)
                        : beginAdd(cat, meta.defaultColor)
                    }
                    aria-label={`Add status in ${meta.label}`}
                    title={`Add ${meta.label.toLowerCase()} status`}
                    className="w-6 h-6 rounded-[4px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {isAdding && (
                <form
                  onSubmit={(e) => submitAdd(e, cat)}
                  className="px-4 py-3 bg-[#141418] border-b border-white/[0.06] space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      autoFocus
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={`New ${meta.label.toLowerCase()} status name...`}
                      className="h-8 px-2.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newDescription}
                      onChange={(e) => setNewDescription(e.target.value)}
                      placeholder="Description (optional)"
                      className="h-8 px-2.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-200 placeholder:text-muted focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="relative flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setColorPopoverTargetId((curr) =>
                            curr === `__new_${cat}` ? null : `__new_${cat}`
                          )
                        }
                        aria-label={`Select status color for new ${meta.label}`}
                        className="h-7 px-2 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {scope === 'issue' ? (
                          <StatusIcon
                            status={`__new_${cat}`}
                            category={cat as StatusCategory}
                            color={newColor}
                            startedProgress={cat === 'started' ? 0.5 : undefined}
                            className="w-3.5 h-3.5"
                          />
                        ) : (
                          <ProjectStatusIcon
                            status={`__new_${cat}`}
                            category={cat as ProjectStatusCategory}
                            color={newColor}
                            className="w-3.5 h-3.5"
                          />
                        )}
                        <span className="text-[11px] text-zinc-300 font-mono uppercase">
                          {newColor}
                        </span>
                      </button>
                      {colorPopoverTargetId === `__new_${cat}` && (
                        <div className="absolute left-0 top-8 z-50">
                          <StatusColorPillPopover
                            value={newColor}
                            label={`new ${meta.label}`}
                            onSelect={setNewColor}
                            onClose={() => setColorPopoverTargetId(null)}
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAddingCategory(null)}
                        className="h-7 px-2.5 rounded-[5px] text-[11px] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!newName.trim()}
                        className="h-7 px-3 rounded-[5px] bg-[#5E6AD2] hover:bg-[#6A76DE] disabled:opacity-40 disabled:pointer-events-none text-[11px] font-medium text-white cursor-pointer"
                      >
                        Add status
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="divide-y divide-white/[0.04]">
                {catStates.length === 0 ? (
                  <div className="px-4 py-2 text-[11px] text-muted">
                    No statuses in {meta.label}.
                  </div>
                ) : (
                  catStates.map((s, idx) => {
                    const isEditing = editingId === s.id;
                    const count =
                      scope === 'issue'
                        ? issueCountByStatus.get(s.id) ?? 0
                        : projectCountByStatus.get(s.id) ?? 0;
                    const isOnlyInCat = catStates.length <= 1;

                    return (
                      <div
                        key={s.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 group hover:bg-white/[0.02]"
                      >
                        {isEditing ? (
                          <div className="flex-1 flex flex-col gap-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                autoFocus
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    commitEdit();
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setEditingId(null);
                                  }
                                }}
                                aria-label={`Status name for ${s.name}`}
                                className="h-7 px-2 rounded-[5px] bg-[#0E0E10] border border-[#5E6AD2]/70 text-[12px] text-zinc-100 focus:outline-none"
                              />
                              <input
                                type="text"
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    commitEdit();
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setEditingId(null);
                                  }
                                }}
                                placeholder="Description (optional)"
                                aria-label={`Description for ${s.name}`}
                                className="h-7 px-2 rounded-[5px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-200 placeholder:text-muted focus:outline-none"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="relative flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setColorPopoverTargetId((curr) =>
                                      curr === `__edit_${s.id}` ? null : `__edit_${s.id}`
                                    )
                                  }
                                  aria-label={`Change color for ${s.name}`}
                                  className="h-6 px-2 rounded-[5px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  {scope === 'issue' ? (
                                    <StatusIcon
                                      status={s.id}
                                      category={s.category as StatusCategory}
                                      color={editColor}
                                      startedProgress={workspaceStore.getStartedProgress(s.id)}
                                      className="w-3.5 h-3.5"
                                    />
                                  ) : (
                                    <ProjectStatusIcon
                                      status={s.id}
                                      category={s.category as ProjectStatusCategory}
                                      color={editColor}
                                      className="w-3.5 h-3.5"
                                    />
                                  )}
                                  <span className="text-[10px] font-mono text-zinc-300 uppercase">
                                    {editColor}
                                  </span>
                                </button>
                                {colorPopoverTargetId === `__edit_${s.id}` && (
                                  <div className="absolute left-0 top-7 z-50">
                                    <StatusColorPillPopover
                                      value={editColor}
                                      label={s.name}
                                      onSelect={setEditColor}
                                      onClose={() => setColorPopoverTargetId(null)}
                                    />
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="h-6 px-2 rounded-[4px] text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={commitEdit}
                                  className="h-6 px-2.5 rounded-[4px] bg-[#5E6AD2] text-[11px] font-medium text-white inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Save</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div className="relative pt-0.5 shrink-0">
                                <button
                                  type="button"
                                  title={`Change color for ${s.name}`}
                                  aria-label={`Change color for ${s.name}`}
                                  onClick={() =>
                                    setColorPopoverTargetId((curr) =>
                                      curr === s.id ? null : s.id
                                    )
                                  }
                                  className="p-0.5 -m-0.5 rounded-[5px] hover:bg-white/[0.08] cursor-pointer flex items-center justify-center transition-colors"
                                >
                                  {scope === 'issue' ? (
                                    <StatusIcon
                                      status={s.id}
                                      category={s.category as StatusCategory}
                                      color={s.color}
                                      startedProgress={workspaceStore.getStartedProgress(s.id)}
                                      className="w-4 h-4"
                                    />
                                  ) : (
                                    <ProjectStatusIcon
                                      status={s.id}
                                      category={s.category as ProjectStatusCategory}
                                      color={s.color}
                                      className="w-4 h-4"
                                    />
                                  )}
                                </button>
                                {colorPopoverTargetId === s.id && (
                                  <div className="absolute left-0 top-7 z-50">
                                    <StatusColorPillPopover
                                      value={s.color}
                                      label={s.name}
                                      onSelect={(nextColor) => {
                                        if (scope === 'issue') {
                                          workspaceStore.updateWorkflowState(s.id, {
                                            color: nextColor,
                                          });
                                        } else {
                                          workspaceStore.updateProjectStatus(s.id, {
                                            color: nextColor,
                                          });
                                        }
                                      }}
                                      onClose={() => setColorPopoverTargetId(null)}
                                    />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-[13px] font-medium text-zinc-200 truncate">
                                    {s.name}
                                  </span>
                                  {s.isDefault && (
                                    <span className="text-[11px] text-zinc-400 shrink-0">
                                      · Default
                                    </span>
                                  )}
                                </div>
                                {(count > 0 || s.description) && (
                                  <div className="text-[11px] text-muted truncate mt-0.5">
                                    {count > 0 && (
                                      <span className="font-mono tabular-nums">
                                        {count}{' '}
                                        {scope === 'issue'
                                          ? count === 1
                                            ? 'issue'
                                            : 'issues'
                                          : count === 1
                                            ? 'project'
                                            : 'projects'}
                                      </span>
                                    )}
                                    {count > 0 && s.description && ' · '}
                                    {s.description && <span>{s.description}</span>}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {canSetDefault && !s.isDefault && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    scope === 'issue'
                                      ? workspaceStore.setDefaultWorkflowState(s.id)
                                      : workspaceStore.setDefaultProjectStatus(s.id)
                                  }
                                  className="h-6 px-2 rounded-[4px] bg-white/[0.04] hover:bg-white/[0.09] text-[11px] text-zinc-400 hover:text-zinc-100 opacity-60 hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer whitespace-nowrap"
                                >
                                  Set default
                                </button>
                              )}

                              {catStates.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() =>
                                      scope === 'issue'
                                        ? workspaceStore.moveWorkflowState(s.id, -1)
                                        : workspaceStore.moveProjectStatus(s.id, -1)
                                    }
                                    title="Move up"
                                    aria-label={`Move ${s.name} up`}
                                    className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === catStates.length - 1}
                                    onClick={() =>
                                      scope === 'issue'
                                        ? workspaceStore.moveWorkflowState(s.id, 1)
                                        : workspaceStore.moveProjectStatus(s.id, 1)
                                    }
                                    title="Move down"
                                    aria-label={`Move ${s.name} down`}
                                    className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  beginEdit(s.id, s.name, s.color, s.description)
                                }
                                title={`Edit ${s.name}`}
                                aria-label={`Edit ${s.name}`}
                                className="p-1.5 rounded-[5px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                disabled={isOnlyInCat}
                                onClick={() =>
                                  scope === 'issue'
                                    ? workspaceStore.deleteWorkflowState(s.id)
                                    : workspaceStore.deleteProjectStatus(s.id)
                                }
                                title={
                                  isOnlyInCat
                                    ? 'Keep at least one status in each category'
                                    : `Delete ${s.name}`
                                }
                                aria-label={`Delete ${s.name}`}
                                className="p-1.5 rounded-[5px] text-muted hover:text-red-300 hover:bg-red-500/10 disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {scope === 'issue' && (
        <div className="px-4 py-3 border-t border-white/[0.06] bg-[#16161A] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <div className="text-[12px] font-medium text-zinc-200">
              Issue ordering
            </div>
            <div className="text-[11px] text-muted">
              When an issue moves to a later status, place it...
            </div>
          </div>

          <div
            role="group"
            aria-label="Issue ordering on status change"
            className="inline-flex items-center p-0.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.08]"
          >
            {ORDERING_OPTIONS.map((opt) => {
              const active = workspaceStore.statusMoveOrdering === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => workspaceStore.setStatusMoveOrdering(opt.value)}
                  className={`h-6 px-2.5 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white/[0.1] text-zinc-100'
                      : 'text-muted hover:text-zinc-300'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {body}
    </div>
  );
});
