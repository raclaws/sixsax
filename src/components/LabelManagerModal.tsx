import { useEffect, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { Check, FolderPlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { CURATED_COLORS } from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import { LabelScope } from '../types/issue';
import { ColorSwatchPicker, CompactSelect } from './ui/SharedPrimitives';

interface LabelManagerModalProps {
  onClose: () => void;
  embedded?: boolean;
}

export const LabelManagerModal = observer(function LabelManagerModal({
  onClose,
  embedded = false,
}: LabelManagerModalProps) {
  const [scope, setScope] = useState<LabelScope>(workspaceStore.labelManagerScope);
  const domains = workspaceStore.orderedDomains;
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(CURATED_COLORS[0]);
  const [newGroupId, setNewGroupId] = useState<string>('');
  const [newLabelDomainId, setNewLabelDomainId] = useState<string>('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(CURATED_COLORS[0]);
  const [editGroupId, setEditGroupId] = useState<string>('');
  const [editLabelDomainId, setEditLabelDomainId] = useState<string>('');

  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupExclusive, setNewGroupExclusive] = useState(true);
  const [newGroupDomainId, setNewGroupDomainId] = useState<string>('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState('');

  useEffect(() => {
    setScope(workspaceStore.labelManagerScope);
  }, []);

  const allScopedLabels =
    scope === 'issue' ? workspaceStore.issueLabels : workspaceStore.projectLabels;
  const allScopedGroups =
    scope === 'issue'
      ? workspaceStore.issueLabelGroups
      : workspaceStore.projectLabelGroups;

  const matchesDomainFilter = (domainId?: string | null) => {
    if (domainFilter === 'all') return true;
    if (domainFilter === 'shared') return !domainId;
    return domainId === domainFilter;
  };

  const scopedLabels = allScopedLabels.filter((l) => matchesDomainFilter(l.domainId));
  const scopedGroups = allScopedGroups.filter((g) => matchesDomainFilter(g.domainId));
  const domainLabelName = (domainId?: string | null) => {
    if (!domainId) return 'Shared';
    const d = workspaceStore.domainsById.get(domainId);
    return d ? d.name : 'Shared';
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    workspaceStore.createLabel(
      newName,
      newColor,
      scope,
      newGroupId || null,
      newGroupId ? null : newLabelDomainId || null
    );
    setNewName('');
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    const created = workspaceStore.createLabelGroup(
      newGroupName,
      scope,
      newGroupExclusive,
      newGroupDomainId || null
    );
    if (created) {
      setNewGroupName('');
    }
  };

  const beginEdit = (
    id: string,
    name: string,
    color: string,
    groupId: string | null | undefined,
    domainId: string | null | undefined
  ) => {
    setEditingId(id);
    setEditName(name);
    setEditColor(color);
    setEditGroupId(groupId ?? '');
    setEditLabelDomainId(domainId ?? '');
  };

  const commitEdit = () => {
    if (!editingId) return;
    workspaceStore.updateLabel(editingId, {
      name: editName,
      color: editColor,
      groupId: editGroupId || null,
      domainId: editGroupId ? undefined : editLabelDomainId || null,
    });
    setEditingId(null);
  };

  const bodyContent = (
    <>
      {!embedded && (
        <div className="px-4 h-11 flex items-center justify-between border-b border-white/[0.06]">
          <span className="text-[13px] font-semibold text-zinc-100">
            Workspace labels
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close labels manager"
            className="p-1 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

        {/* Scope Tabs */}
        <div className="px-4 pt-2.5 pb-2 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 bg-[#16161A]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setScope('issue');
                setEditingId(null);
                setEditingGroupId(null);
                setNewGroupId('');
              }}
              className={`h-7 px-3 rounded-[5px] text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                scope === 'issue'
                  ? 'bg-white/[0.09] text-zinc-100'
                  : 'text-muted hover:text-zinc-300'
              }`}
            >
              Issue labels{' '}
              <span className="font-mono text-[11px] text-zinc-400 tabular-nums ml-1">
                {workspaceStore.issueLabels.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('project');
                setEditingId(null);
                setEditingGroupId(null);
                setNewGroupId('');
              }}
              className={`h-7 px-3 rounded-[5px] text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                scope === 'project'
                  ? 'bg-white/[0.09] text-zinc-100'
                  : 'text-muted hover:text-zinc-300'
              }`}
            >
              Project labels{' '}
              <span className="font-mono text-[11px] text-zinc-400 tabular-nums ml-1">
                {workspaceStore.projectLabels.length}
              </span>
            </button>
          </div>
          {domains.length > 1 && (
            <CompactSelect
              ariaLabel="Filter labels by domain"
              value={domainFilter}
              onChange={(val) => {
                setDomainFilter(val);
                if (val !== 'all' && val !== 'shared') {
                  setNewGroupDomainId(val);
                  setNewLabelDomainId(val);
                } else {
                  setNewGroupDomainId('');
                  setNewLabelDomainId('');
                }
              }}
              buttonClassName="h-7 text-[11px]"
              options={[
                { value: 'all', label: 'All domains' },
                { value: 'shared', label: 'Shared' },
                ...domains.map((d) => ({ value: d.id, label: d.name })),
              ]}
            />
          )}
        </div>

        {/* 1-Level Label Groups Section */}
        <div className="px-4 py-3 border-b border-white/[0.06] bg-[#141418] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-400">
              Label groups
            </span>
            <span className="text-[10px] text-muted">
              Optional 1-level parent groups
            </span>
          </div>

          <form onSubmit={handleCreateGroup} className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder={`New ${scope} label group...`}
              className="flex-1 min-w-[140px] h-7 px-2.5 rounded-[5px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
            />
            {domains.length > 1 && (
              <CompactSelect
                ariaLabel="New label group domain"
                value={newGroupDomainId}
                onChange={setNewGroupDomainId}
                buttonClassName="h-7 text-[11px]"
                options={[
                  { value: '', label: 'Shared' },
                  ...domains.map((d) => ({ value: d.id, label: d.name })),
                ]}
              />
            )}
            <button
              type="button"
              onClick={() => setNewGroupExclusive((v) => !v)}
              title="Toggle single-select vs multi-select for new group"
              className="h-7 px-2 rounded-[5px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-zinc-300 cursor-pointer whitespace-nowrap"
            >
              {newGroupExclusive ? 'Single-select' : 'Multi-select'}
            </button>
            <button
              type="submit"
              disabled={!newGroupName.trim()}
              aria-label="Add label group"
              className="h-7 px-2.5 rounded-[5px] bg-white/[0.08] hover:bg-white/[0.14] disabled:opacity-40 disabled:pointer-events-none text-[11px] font-medium text-zinc-100 inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <FolderPlus className="w-3 h-3" />
              <span>Group</span>
            </button>
          </form>

          {scopedGroups.length > 0 && (
            <div className="space-y-1 pt-0.5">
              {scopedGroups.map((grp) => {
                const isEditingGrp = editingGroupId === grp.id;
                return (
                  <div
                    key={grp.id}
                    className="h-7 px-2 rounded-[5px] bg-white/[0.025] border border-white/[0.05] flex items-center justify-between gap-2 text-[12px]"
                  >
                    {isEditingGrp ? (
                      <div className="flex-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={editGroupName}
                          onChange={(e) => setEditGroupName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              workspaceStore.updateLabelGroup(grp.id, {
                                name: editGroupName,
                              });
                              setEditingGroupId(null);
                            } else if (e.key === 'Escape') {
                              setEditingGroupId(null);
                            }
                          }}
                          className="flex-1 h-5 px-1.5 rounded bg-[#0E0E10] border border-[#5E6AD2]/70 text-[11px] text-zinc-100 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            workspaceStore.updateLabelGroup(grp.id, {
                              name: editGroupName,
                            });
                            setEditingGroupId(null);
                          }}
                          className="p-0.5 rounded bg-[#5E6AD2] text-white cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-zinc-200 truncate">{grp.name}</span>
                          {domains.length > 1 && (
                            <span className="text-[10px] text-muted shrink-0">
                              · {domainLabelName(grp.domainId)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {domains.length > 1 && (
                            <CompactSelect
                              ariaLabel={`Domain for group ${grp.name}`}
                              value={grp.domainId ?? ''}
                              onChange={(val) =>
                                workspaceStore.updateLabelGroup(grp.id, {
                                  domainId: val || null,
                                })
                              }
                              buttonClassName="h-5 text-[10px]"
                              options={[
                                { value: '', label: 'Shared' },
                                ...domains.map((d) => ({ value: d.id, label: d.name })),
                              ]}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              workspaceStore.updateLabelGroup(grp.id, {
                                exclusive: !grp.exclusive,
                              })
                            }
                            className="h-5 px-1.5 rounded-[4px] bg-white/[0.04] hover:bg-white/[0.09] text-[10px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                          >
                            {grp.exclusive ? 'Single-select' : 'Multi-select'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGroupId(grp.id);
                              setEditGroupName(grp.name);
                            }}
                            title="Rename group"
                            className="p-1 rounded text-muted hover:text-zinc-200 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => workspaceStore.deleteLabelGroup(grp.id)}
                            title="Delete group"
                            className="p-1 rounded text-muted hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* New Label Form */}
        <form
          onSubmit={handleCreate}
          className="p-4 border-b border-white/[0.06] space-y-2.5 bg-[#16161A]"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={
                scope === 'project'
                  ? 'New project label name...'
                  : 'New issue label name...'
              }
              className="flex-1 h-8 px-2.5 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] focus:border-[#5E6AD2]/70 text-[13px] text-zinc-100 placeholder:text-muted focus:outline-none"
            />
            {allScopedGroups.length > 0 && (
              <CompactSelect
                ariaLabel="New label group"
                value={newGroupId}
                onChange={setNewGroupId}
                buttonClassName="h-8"
                options={[
                  { value: '', label: 'No group' },
                  ...allScopedGroups.map((g) => ({ value: g.id, label: g.name })),
                ]}
              />
            )}
            {domains.length > 1 && !newGroupId && (
              <CompactSelect
                ariaLabel="New label domain"
                value={newLabelDomainId}
                onChange={setNewLabelDomainId}
                buttonClassName="h-8 text-[11px]"
                options={[
                  { value: '', label: 'Shared' },
                  ...domains.map((d) => ({ value: d.id, label: d.name })),
                ]}
              />
            )}
            <button
              type="submit"
              disabled={!newName.trim()}
              className="h-8 px-3 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] disabled:opacity-40 disabled:pointer-events-none text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted">Color</span>
            <ColorSwatchPicker
              value={newColor}
              onChange={setNewColor}
              size="md"
              ringOffsetClass="ring-offset-[#16161A]"
            />
          </div>
        </form>

        <div className="max-h-[250px] overflow-y-auto divide-y divide-white/[0.05]">
          {scopedLabels.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px] text-muted">
              No {scope} labels yet. Add one above.
            </div>
          ) : (
            scopedLabels.map((lbl) => {
              const isEditing = editingId === lbl.id;
              const grp = lbl.groupId
                ? workspaceStore.labelGroupsById.get(lbl.groupId)
                : null;
              return (
                <div
                  key={lbl.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3"
                >
                  {isEditing ? (
                    <div className="flex-1 flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          autoFocus
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit();
                            else if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="flex-1 h-7 px-2 rounded-[5px] bg-[#0E0E10] border border-[#5E6AD2]/70 text-[12px] text-zinc-100 focus:outline-none"
                        />
                        {allScopedGroups.length > 0 && (
                          <CompactSelect
                            ariaLabel={`Group for ${lbl.name}`}
                            value={editGroupId}
                            onChange={setEditGroupId}
                            options={[
                              { value: '', label: 'No group' },
                              ...allScopedGroups.map((g) => ({ value: g.id, label: g.name })),
                            ]}
                          />
                        )}
                        {domains.length > 1 && !editGroupId && (
                          <CompactSelect
                            ariaLabel={`Domain for ${lbl.name}`}
                            value={editLabelDomainId}
                            onChange={setEditLabelDomainId}
                            options={[
                              { value: '', label: 'Shared' },
                              ...domains.map((d) => ({ value: d.id, label: d.name })),
                            ]}
                          />
                        )}
                        <button
                          type="button"
                          onClick={commitEdit}
                          className="p-1.5 rounded-[5px] bg-[#5E6AD2] text-white cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {CURATED_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditColor(c)}
                            className={`w-3.5 h-3.5 rounded-[3px] cursor-pointer ${
                              editColor === c ? 'ring-2 ring-white' : ''
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: lbl.color }}
                        />
                        <span className="text-[13px] text-zinc-200 truncate">
                          {lbl.name}
                        </span>
                        {grp && (
                          <span className="text-[11px] text-muted truncate">
                            · {grp.name}
                          </span>
                        )}
                        {domains.length > 1 && (
                          <span className="text-[10px] text-muted shrink-0">
                            · {domainLabelName(lbl.domainId)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {allScopedGroups.length > 0 && (
                          <CompactSelect
                            ariaLabel={`Assign group for ${lbl.name}`}
                            value={lbl.groupId ?? ''}
                            onChange={(val) =>
                              workspaceStore.updateLabel(lbl.id, {
                                groupId: val || null,
                              })
                            }
                            buttonClassName="h-6 text-[11px]"
                            options={[
                              { value: '', label: 'No group' },
                              ...allScopedGroups.map((g) => ({ value: g.id, label: g.name })),
                            ]}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            beginEdit(lbl.id, lbl.name, lbl.color, lbl.groupId, lbl.domainId)
                          }
                          title="Edit label"
                          className="p-1.5 rounded-[5px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => workspaceStore.deleteLabel(lbl.id)}
                          title="Delete label"
                          className="p-1.5 rounded-[5px] text-muted hover:text-red-300 hover:bg-red-500/10 cursor-pointer"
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
    </>
  );

  if (embedded) {
    return <div className="flex flex-col flex-1 min-h-0">{bodyContent}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Manage labels"
        className="w-full max-w-[500px] mx-4 rounded-[10px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden"
      >
        {bodyContent}
      </div>
    </div>
  );
});
