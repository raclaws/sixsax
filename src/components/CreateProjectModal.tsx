import { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { FileText, Tag, X } from 'lucide-react';
import {
  CURATED_COLORS,
  PRIORITY_META,
} from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import { isLabelVisibleInDomain } from '../store/storeHelpers';
import {
  IssuePriority,
  ProjectMilestone,
  ProjectStatus,
  ProjectTemplate,
} from '../types/issue';
import { PriorityIcon, ProjectStatusIcon } from './Icons';
import { SearchablePicker } from './SearchablePicker';
import { DatePickerField } from './ui/DatePicker';
import { ProjectBadge, ProjectIconColorPopover } from './ui/ProjectIconPicker';
import { getNormalizedShortcutKey } from './ui/SharedPrimitives';
import { pickRandomDefaultProjectIcon } from '../utils/projectIcons';

interface CreateProjectModalProps {
  onClose: () => void;
}

type ActivePopover = 'domain' | 'template' | 'status' | 'priority' | 'labels' | null;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || target.isContentEditable;
}

export const CreateProjectModal = observer(function CreateProjectModal({
  onClose,
}: CreateProjectModalProps) {
  const defaults = workspaceStore.createProjectDefaults;
  const domains = workspaceStore.orderedDomains;
  const multiDomain = domains.length > 1;
  const initialDomainId =
    (defaults?.domainId && workspaceStore.domainsById.has(defaults.domainId)
      ? defaults.domainId
      : null) ??
    workspaceStore.effectiveDomainId ??
    workspaceStore.defaultDomainId;
  const [domainId, setDomainId] = useState<string>(initialDomainId);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [overview, setOverview] = useState('');
  const [color, setColor] = useState(CURATED_COLORS[0]);
  const [icon, setIcon] = useState<string>(
    () => defaults?.icon?.trim() || pickRandomDefaultProjectIcon()
  );
  const [status, setStatus] = useState<ProjectStatus>(
    defaults?.status ?? workspaceStore.defaultProjectStatusId
  );
  const [priority, setPriority] = useState<IssuePriority>(defaults?.priority ?? 'medium');
  const [labels, setLabels] = useState<string[]>(defaults?.labels ?? []);
  const [targetDateStr, setTargetDateStr] = useState('');
  const [appliedTemplate, setAppliedTemplate] = useState<ProjectTemplate | null>(null);
  const [openPopover, setOpenPopover] = useState<ActivePopover>(null);
  const [iconPopoverOpen, setIconPopoverOpen] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const closePopoverAndRefocus = () => {
    setOpenPopover(null);
    dialogRef.current?.focus();
  };

  const applyTemplate = (tpl: ProjectTemplate) => {
    setAppliedTemplate(tpl);
    if (!name.trim()) setName(tpl.name);
    setDescription(tpl.description);
    setOverview(tpl.overview);
    setColor(tpl.color);
    setIcon(tpl.icon?.trim() || pickRandomDefaultProjectIcon());
    setStatus(tpl.status);
    setPriority(tpl.priority);
    setLabels([...tpl.labels]);
  };

  useEffect(() => {
    inputRef.current?.focus();
    const initialTplId = workspaceStore.createProjectTemplateId;
    if (initialTplId) {
      const tpl = workspaceStore.projectTemplates.find((t) => t.id === initialTplId);
      if (tpl) applyTemplate(tpl);
      workspaceStore.clearCreateProjectTemplate();
    }
  }, []);

  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [openPopover]);

  const submit = () => {
    if (!name.trim()) return;
    const targetDate = targetDateStr
      ? new Date(`${targetDateStr}T23:59:59`).getTime()
      : null;

    const milestoneStubs = appliedTemplate?.milestones ?? [];
    const createdMilestones: ProjectMilestone[] = milestoneStubs.map((m, idx) => ({
      id: `ms_${Date.now().toString(36)}_${idx}`,
      title: m.title,
      description: m.description ?? '',
      targetDate: null,
      completed: false,
    }));

    const created = workspaceStore.createProject({
      name,
      description,
      overview,
      color,
      icon,
      domainId,
      status,
      priority,
      health: defaults?.health ?? null,
      targetDate,
      labels,
      milestones: createdMilestones,
    });

    if (created && appliedTemplate && appliedTemplate.starterIssues.length > 0) {
      for (const stub of appliedTemplate.starterIssues) {
        const msId =
          typeof stub.milestoneIndex === 'number' &&
          createdMilestones[stub.milestoneIndex]
            ? createdMilestones[stub.milestoneIndex].id
            : null;
        const subStatus = stub.status
          ? workspaceStore.categoryDefaultStatusIdForDomain(
              created.domainId ?? domainId,
              workspaceStore.getStatusCategory(stub.status)
            )
          : workspaceStore.defaultIssueStatusIdForDomain(created.domainId ?? domainId);
        workspaceStore.createIssue({
          title: stub.title,
          description: stub.description ?? '',
          status: subStatus,
          priority: stub.priority ?? priority,
          domainId: created.domainId ?? domainId,
          projectId: created.id,
          milestoneId: msId,
          labels: stub.labels,
          estimate: stub.estimate ?? null,
        });
      }
    }

    if (created) {
      workspaceStore.setView('project', created.id);
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (openPopover) {
        closePopoverAndRefocus();
      } else if (isEditableElement(e.target)) {
        (e.target as HTMLElement).blur();
        dialogRef.current?.focus();
      } else {
        onClose();
      }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      submit();
      return;
    }
    if (openPopover) return;

    const inField = isEditableElement(e.target);
    const useShortcut =
      (e.altKey && !e.metaKey && !e.ctrlKey) ||
      (!inField && !e.metaKey && !e.ctrlKey && !e.altKey);
    if (!useShortcut) return;

    const key = getNormalizedShortcutKey(e);
    if (key === 's' && !e.shiftKey) {
      e.preventDefault();
      setOpenPopover('status');
    } else if (key === 'p' && !e.shiftKey) {
      e.preventDefault();
      setOpenPopover('priority');
    } else if (key === 'l' && !e.shiftKey) {
      e.preventDefault();
      setOpenPopover('labels');
    } else if (key === 't' && !e.shiftKey && workspaceStore.projectTemplates.length > 0) {
      e.preventDefault();
      setOpenPopover('template');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-label="New project"
        onKeyDown={handleKeyDown}
        className="w-full max-w-[540px] mx-4 rounded-[10px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-visible focus:outline-none"
      >
        <div className="px-4 h-10 flex items-center justify-between border-b border-white/[0.06]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[12px] font-medium text-zinc-300">New project</span>
            {appliedTemplate && (
              <span className="h-5 px-2 rounded-[4px] bg-[#5E6AD2]/18 border border-[#5E6AD2]/35 text-[11px] text-[#B4BCF9] inline-flex items-center gap-1 truncate">
                <FileText className="w-3 h-3 shrink-0" />
                <span className="truncate">{appliedTemplate.name}</span>
              </span>
            )}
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

        <div className="p-4 space-y-3">
          <input
            ref={inputRef}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name"
            className="w-full bg-transparent text-[16px] font-semibold text-zinc-100 placeholder:text-muted focus:outline-none"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add a short summary or scope..."
            rows={3}
            className="w-full bg-transparent text-[13px] text-zinc-300 placeholder:text-muted leading-relaxed resize-none focus:outline-none"
          />

          <div ref={toolbarRef} className="flex flex-wrap items-center gap-2 pt-1">
            {/* Domain Picker (when > 1 domain) */}
            {multiDomain && (
              <div className="relative">
                <button
                  type="button"
                  aria-label={`Project domain: ${workspaceStore.getDomain(domainId).name}`}
                  onClick={() =>
                    setOpenPopover((p) => (p === 'domain' ? null : 'domain'))
                  }
                  className="h-7 px-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[12px] text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ProjectBadge
                    color={workspaceStore.getDomain(domainId).color}
                    icon={workspaceStore.getDomain(domainId).icon}
                    fallbackKey={domainId}
                    size="xs"
                  />
                  <span>{workspaceStore.getDomain(domainId).name}</span>
                </button>
                {openPopover === 'domain' && (
                  <SearchablePicker
                    ariaLabel="Select project domain"
                    placeholder="Search domains..."
                    direction="down"
                    widthClassName="w-52"
                    onClose={closePopoverAndRefocus}
                    items={domains.map((d, idx) => ({
                      id: d.id,
                      label: d.name,
                      sublabel: d.key,
                      hotkey: idx < 9 ? String(idx + 1) : undefined,
                      icon: (
                        <ProjectBadge
                          color={d.color}
                          icon={d.icon}
                          fallbackKey={d.id}
                          size="xs"
                        />
                      ),
                      isSelected: d.id === domainId,
                    }))}
                    onSelect={(item) => {
                      setDomainId(item.id);
                      setLabels((prev) =>
                        prev.filter((id) => {
                          const lbl = workspaceStore.labelsById.get(id);
                          return lbl && isLabelVisibleInDomain(lbl, item.id);
                        })
                      );
                    }}
                  />
                )}
              </div>
            )}

            {/* Template Picker */}
            <div className="relative">
              <button
                type="button"
                aria-label="Project template"
                title="Apply project template (T / ⌥T)"
                onClick={() =>
                  setOpenPopover((p) => (p === 'template' ? null : 'template'))
                }
                className={`h-7 px-2.5 rounded-[6px] border text-[12px] inline-flex items-center gap-1.5 cursor-pointer ${
                  appliedTemplate || openPopover === 'template'
                    ? 'bg-[#5E6AD2]/15 border-[#5E6AD2]/40 text-[#C7CDFC]'
                    : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-300'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>{appliedTemplate ? appliedTemplate.name : 'Template'}</span>
              </button>
              {openPopover === 'template' && (
                <SearchablePicker
                  ariaLabel="Select project template"
                  placeholder="Search templates..."
                  emptyMessage="No project templates yet"
                  direction="down"
                  onClose={closePopoverAndRefocus}
                  items={workspaceStore.projectTemplates.map((tpl, idx) => ({
                    id: tpl.id,
                    label: tpl.name,
                    sublabel: `${tpl.milestones.length}ms · ${tpl.starterIssues.length}iss`,
                    hotkey: idx < 9 ? String(idx + 1) : undefined,
                    icon: (
                      <span
                        className="w-2 h-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: tpl.color }}
                      />
                    ),
                    isSelected: appliedTemplate?.id === tpl.id,
                  }))}
                  onSelect={(item) => {
                    const found = workspaceStore.projectTemplates.find(
                      (t) => t.id === item.id
                    );
                    if (found) applyTemplate(found);
                  }}
                  footer={
                    <button
                      type="button"
                      onClick={() => {
                        setOpenPopover(null);
                        workspaceStore.setTemplateManagerOpen(true, 'project');
                      }}
                      className="text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                    >
                      Manage templates...
                    </button>
                  }
                />
              )}
            </div>

            {/* Status Picker */}
            <div className="relative">
              <button
                type="button"
                aria-label="Project status"
                title="Change status (S / ⌥S)"
                onClick={() =>
                  setOpenPopover((p) => (p === 'status' ? null : 'status'))
                }
                className="h-7 px-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[12px] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ProjectStatusIcon
                  status={status}
                  category={workspaceStore.getProjectStatusDef(status).category}
                  color={workspaceStore.getProjectStatusDef(status).color}
                  className="w-3.5 h-3.5 shrink-0"
                />
                <span>{workspaceStore.getProjectStatusDef(status).name}</span>
              </button>
              {openPopover === 'status' && (
                <SearchablePicker
                  ariaLabel="Select project status"
                  placeholder="Search status..."
                  direction="down"
                  widthClassName="w-52"
                  onClose={closePopoverAndRefocus}
                  items={workspaceStore.orderedProjectStatuses.map((s, idx) => ({
                    id: s.id,
                    label: s.name,
                    hotkey: s.hotkey ?? (idx < 9 ? String(idx + 1) : undefined),
                    icon: (
                      <ProjectStatusIcon
                        status={s.id}
                        category={s.category}
                        color={s.color}
                        className="w-3.5 h-3.5"
                      />
                    ),
                    isSelected: s.id === status,
                  }))}
                  onSelect={(item) => setStatus(item.id as ProjectStatus)}
                />
              )}
            </div>

            {/* Priority Picker */}
            <div className="relative">
              <button
                type="button"
                aria-label="Project priority"
                title="Change priority (P / ⌥P)"
                onClick={() =>
                  setOpenPopover((p) => (p === 'priority' ? null : 'priority'))
                }
                className="h-7 px-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[12px] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PriorityIcon priority={priority} className="w-3.5 h-3.5 shrink-0" />
                <span>{PRIORITY_META[priority].label}</span>
              </button>
              {openPopover === 'priority' && (
                <SearchablePicker
                  ariaLabel="Select project priority"
                  placeholder="Search priority..."
                  direction="down"
                  widthClassName="w-48"
                  onClose={closePopoverAndRefocus}
                  items={(Object.keys(PRIORITY_META) as IssuePriority[]).map((p) => ({
                    id: p,
                    label: PRIORITY_META[p].label,
                    hotkey: PRIORITY_META[p].hotkey,
                    icon: <PriorityIcon priority={p} className="w-3.5 h-3.5" />,
                    isSelected: p === priority,
                  }))}
                  onSelect={(item) => setPriority(item.id as IssuePriority)}
                />
              )}
            </div>

            {/* Labels Picker */}
            <div className="relative">
              <button
                type="button"
                aria-label="Project labels"
                title="Pick labels (L / ⌥L)"
                onClick={() =>
                  setOpenPopover((p) => (p === 'labels' ? null : 'labels'))
                }
                className="h-7 px-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[12px] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5 text-muted shrink-0" />
                <span>{labels.length > 0 ? `${labels.length} labels` : 'Labels'}</span>
              </button>
              {openPopover === 'labels' && (
                <SearchablePicker
                  ariaLabel="Select project labels"
                  placeholder="Filter labels..."
                  emptyMessage="No project labels"
                  multiSelect
                  showGroupHeaders
                  direction="down"
                  onClose={closePopoverAndRefocus}
                  items={workspaceStore.labelsForDomain('project', domainId).map((lbl) => {
                    const grp = lbl.groupId
                      ? workspaceStore.labelGroupsById.get(lbl.groupId)
                      : null;
                    return {
                      id: lbl.id,
                      label: lbl.name,
                      groupName: grp?.name,
                      groupExclusive: grp?.exclusive,
                      icon: (
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: lbl.color }}
                        />
                      ),
                      isSelected: labels.includes(lbl.id),
                    };
                  })}
                  onSelect={(item) =>
                    setLabels((prev) =>
                      prev.includes(item.id)
                        ? prev.filter((id) => id !== item.id)
                        : [...prev, item.id]
                    )
                  }
                />
              )}
            </div>

            <DatePickerField
              valueStr={targetDateStr}
              ariaLabel="Target date"
              placeholder="Target date"
              onChange={(_ts, ds) => setTargetDateStr(ds)}
            />
          </div>

          <div className="relative flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIconPopoverOpen((v) => !v)}
              aria-label="Choose project icon and color"
              className="h-7 px-2 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] inline-flex items-center gap-2 text-[12px] text-zinc-200 cursor-pointer"
            >
              <ProjectBadge color={color} icon={icon} fallbackKey={name || 'new'} size="xs" />
              <span className="text-zinc-300">Icon & color</span>
            </button>
            <span className="font-mono text-[11px] text-muted uppercase">{color}</span>
            {iconPopoverOpen && (
              <div className="absolute left-0 top-9 z-40">
                <ProjectIconColorPopover
                  color={color}
                  icon={icon}
                  onChangeColor={setColor}
                  onChangeIcon={(nextIcon) => {
                    if (nextIcon?.trim()) setIcon(nextIcon.trim());
                  }}
                  onClose={() => setIconPopoverOpen(false)}
                />
              </div>
            )}
          </div>
        </div>

        <div className="px-4 h-12 flex items-center justify-end gap-2 border-t border-white/[0.06] bg-[#16161A] rounded-b-[10px]">
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-3 rounded-[6px] text-[12px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!name.trim()}
            className="h-7 px-3.5 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] disabled:opacity-40 disabled:pointer-events-none text-[12px] font-medium text-white inline-flex items-center gap-2 cursor-pointer"
          >
            <span>Create project</span>
            <span className="font-mono text-[10px] text-white/75">⌘↵</span>
          </button>
        </div>
      </div>
    </div>
  );
});
