import { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Calendar,
  Check,
  FileText,
  Flag,
  FolderKanban,
  Gauge,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  SquarePen,
  Tag,
  X,
} from 'lucide-react';
import { ESTIMATE_POINTS, PRIORITY_META } from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import { isLabelVisibleInDomain } from '../store/storeHelpers';
import { IssuePriority, IssueStatus, IssueTemplate } from '../types/issue';
import { PriorityIcon, StatusIcon } from './Icons';
import { SearchablePicker } from './SearchablePicker';
import { CalendarMonthGrid } from './ui/DatePicker';
import { ProjectBadge } from './ui/ProjectIconPicker';
import { getNormalizedShortcutKey, toDateInputValue } from './ui/SharedPrimitives';
import {
  dateFromLocalStr,
  formatDateWithWeekday,
  parseNaturalDate,
} from '../utils/dateParser';

interface QuickCreateModalProps {
  onClose: () => void;
}

type ActiveSubPopover =
  | 'domain'
  | 'template'
  | 'status'
  | 'priority'
  | 'project'
  | 'milestone'
  | 'labels'
  | 'more'
  | null;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || target.isContentEditable;
}

export const QuickCreateModal = observer(function QuickCreateModal({
  onClose,
}: QuickCreateModalProps) {
  const defaults = workspaceStore.quickCreateDefaults;
  const domains = workspaceStore.orderedDomains;
  const multiDomain = domains.length > 1;

  const defaultProject =
    defaults?.projectId !== undefined
      ? defaults.projectId
      : workspaceStore.activeView === 'project'
        ? workspaceStore.activeProjectId
        : null;

  const initialDomainId =
    (defaults?.domainId && workspaceStore.domainsById.has(defaults.domainId)
      ? defaults.domainId
      : null) ??
    (defaultProject ? workspaceStore.projectsById.get(defaultProject)?.domainId : null) ??
    workspaceStore.effectiveDomainId ??
    workspaceStore.defaultDomainId;

  const defaultStatus: IssueStatus =
    defaults?.status ??
    (workspaceStore.activeView === 'triage'
      ? workspaceStore.categoryDefaultStatusIdForDomain(initialDomainId, 'triage')
      : workspaceStore.activeView === 'backlog'
        ? workspaceStore.categoryDefaultStatusIdForDomain(initialDomainId, 'backlog')
        : workspaceStore.defaultIssueStatusIdForDomain(initialDomainId));

  const defaultPriority: IssuePriority = defaults?.priority ?? 'medium';

  const defaultLabels = defaults?.labelId ? [defaults.labelId] : [];

  const [domainId, setDomainId] = useState<string>(initialDomainId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<IssueStatus>(defaultStatus);
  const [priority, setPriority] = useState<IssuePriority>(defaultPriority);
  const [projectId, setProjectId] = useState<string | null>(defaultProject);
  const [milestoneId, setMilestoneId] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<number | null>(null);
  const [dueDateStr, setDueDateStr] = useState('');
  const [dueDateQuery, setDueDateQuery] = useState('');
  const [showDueCalendar, setShowDueCalendar] = useState(false);
  const [labels, setLabels] = useState<string[]>(defaultLabels);
  const [appliedTemplate, setAppliedTemplate] = useState<IssueTemplate | null>(null);
  const [createMore, setCreateMore] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [openPopover, setOpenPopover] = useState<ActiveSubPopover>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const closePopoverAndRefocus = () => {
    setOpenPopover(null);
    dialogRef.current?.focus();
  };

  const switchDomain = (nextDomainId: string) => {
    if (nextDomainId === domainId) return;
    setDomainId(nextDomainId);
    const curCat = workspaceStore.getStatusCategory(status);
    setStatus(workspaceStore.categoryDefaultStatusIdForDomain(nextDomainId, curCat));
    setLabels((prev) =>
      prev.filter((id) => {
        const lbl = workspaceStore.labelsById.get(id);
        return lbl && isLabelVisibleInDomain(lbl, nextDomainId);
      })
    );
    if (projectId) {
      const proj = workspaceStore.projectsById.get(projectId);
      if (proj && (proj.domainId ?? workspaceStore.defaultDomainId) !== nextDomainId) {
        setProjectId(null);
        setMilestoneId(null);
      }
    }
  };

  const applyTemplate = (tpl: IssueTemplate) => {
    setAppliedTemplate(tpl);
    if (tpl.titlePrefix && !title.startsWith(tpl.titlePrefix)) {
      setTitle(tpl.titlePrefix + title);
    }
    setDescription(tpl.description);
    const targetDom = domainId;
    const tplStatusCat = workspaceStore.getStatusCategory(tpl.status);
    const tplStatusDef = workspaceStore.workflowStatesById.get(tpl.status);
    const resolvedStatus =
      tplStatusDef && (tplStatusDef.domainId ?? workspaceStore.defaultDomainId) === targetDom
        ? tpl.status
        : workspaceStore.categoryDefaultStatusIdForDomain(targetDom, tplStatusCat);
    setStatus(resolvedStatus);
    setPriority(tpl.priority);
    if (tpl.projectId !== null) {
      const proj = workspaceStore.projectsById.get(tpl.projectId);
      if (proj && (proj.domainId ?? workspaceStore.defaultDomainId) === targetDom) {
        setProjectId(tpl.projectId);
      }
    }
    setLabels(
      tpl.labels.filter((id) => {
        const lbl = workspaceStore.labelsById.get(id);
        return lbl && isLabelVisibleInDomain(lbl, targetDom);
      })
    );
    setEstimate(tpl.estimate);
  };

  useEffect(() => {
    titleInputRef.current?.focus();
    const initialTplId = workspaceStore.quickCreateTemplateId;
    if (initialTplId) {
      const tpl = workspaceStore.issueTemplates.find((t) => t.id === initialTplId);
      if (tpl) applyTemplate(tpl);
      workspaceStore.clearQuickCreateTemplate();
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

  const selectedProject = projectId
    ? workspaceStore.projectsById.get(projectId) ?? null
    : null;
  const selectedMilestone =
    selectedProject && milestoneId
      ? selectedProject.milestones.find((m) => m.id === milestoneId) ?? null
      : null;
  const selectedStatusDef = workspaceStore.getStatusDef(status);
  const selectedLabelDefs = labels
    .map((id) => workspaceStore.labelsById.get(id))
    .filter((l): l is NonNullable<typeof l> => Boolean(l));

  const toggleLabel = (id: string) => {
    const lbl = workspaceStore.labelsById.get(id);
    const group = lbl?.groupId
      ? workspaceStore.labelGroupsById.get(lbl.groupId) ?? null
      : null;

    setLabels((prev) => {
      if (prev.includes(id)) {
        return prev.filter((l) => l !== id);
      }
      if (group?.exclusive) {
        const filtered = prev.filter((existingId) => {
          const existingLbl = workspaceStore.labelsById.get(existingId);
          return existingLbl?.groupId !== group.id;
        });
        return [...filtered, id];
      }
      return [...prev, id];
    });
  };

  const submit = () => {
    if (!title.trim()) return;
    const dueDate = dueDateStr
      ? new Date(`${dueDateStr}T23:59:59`).getTime()
      : null;
    const created = workspaceStore.createIssue({
      title,
      description,
      status,
      priority,
      domainId,
      projectId,
      milestoneId,
      dueDate,
      estimate,
      labels,
    });

    if (appliedTemplate && appliedTemplate.subIssues.length > 0) {
      for (const stub of appliedTemplate.subIssues) {
        const subStatus = stub.status
          ? workspaceStore.categoryDefaultStatusIdForDomain(
              created.domainId,
              workspaceStore.getStatusCategory(stub.status)
            )
          : workspaceStore.defaultIssueStatusIdForDomain(created.domainId);
        workspaceStore.createIssue({
          title: stub.title,
          description: '',
          status: subStatus,
          priority: stub.priority ?? priority,
          domainId: created.domainId,
          projectId,
          milestoneId,
          parentId: created.id,
          estimate: stub.estimate ?? null,
        });
      }
    }

    if (createMore) {
      setTitle(appliedTemplate?.titlePrefix ?? '');
      setDescription(appliedTemplate?.description ?? '');
      setOpenPopover(null);
      titleInputRef.current?.focus();
    } else {
      onClose();
    }
  };

  // Context-aware dialog shortcuts matching workspace keys:
  // - Esc in text field blurs focus to the dialog (keeping draft intact); second Esc closes.
  // - Bare keys work when focus is on the dialog/buttons; Alt+<key> works even while typing (uses e.code for macOS Option keys).
  const handleFormKeyDown = (e: React.KeyboardEvent) => {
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
    } else if (key === 'p' && e.shiftKey) {
      e.preventDefault();
      setOpenPopover('project');
    } else if (key === 'm' && e.shiftKey && selectedProject && selectedProject.milestones.length > 0) {
      e.preventDefault();
      setOpenPopover('milestone');
    } else if (key === 'l' && !e.shiftKey) {
      e.preventDefault();
      setOpenPopover('labels');
    } else if (key === 't' && !e.shiftKey && workspaceStore.issueTemplates.length > 0) {
      e.preventDefault();
      setOpenPopover('template');
    } else if ((key === 'd' || key === 'e') && e.shiftKey) {
      e.preventDefault();
      setOpenPopover('more');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-label="New issue"
        onKeyDown={handleFormKeyDown}
        className={`w-full mx-4 rounded-[12px] bg-[#1C1C21] border border-white/[0.11] cadence-overlay cadence-overlay-in transition-[max-width] duration-150 focus:outline-none ${
          expanded ? 'max-w-[760px]' : 'max-w-[640px]'
        }`}
      >
        {/* Top Chrome */}
        <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-6 px-2.5 rounded-[6px] bg-white/[0.08] border border-white/[0.08] inline-flex items-center gap-1.5 text-[12px] font-medium text-zinc-100 shrink-0">
              <SquarePen className="w-3.5 h-3.5 text-zinc-300" />
              <span>Issue</span>
            </span>
            {multiDomain ? (
              <div className="relative">
                <button
                  type="button"
                  aria-label={`Domain: ${workspaceStore.getDomain(domainId).name}`}
                  onClick={() =>
                    setOpenPopover((p) => (p === 'domain' ? null : 'domain'))
                  }
                  className="h-6 px-2 rounded-[6px] bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-200 cursor-pointer shrink-0"
                >
                  <ProjectBadge
                    color={workspaceStore.getDomain(domainId).color}
                    icon={workspaceStore.getDomain(domainId).icon}
                    fallbackKey={domainId}
                    size="xs"
                  />
                  <span>{workspaceStore.getDomain(domainId).key}</span>
                </button>
                {openPopover === 'domain' && (
                  <SearchablePicker
                    ariaLabel="Select domain"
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
                    onSelect={(item) => switchDomain(item.id)}
                  />
                )}
              </div>
            ) : (
              <span className="text-[11px] font-mono text-muted shrink-0">
                {workspaceStore.getDomain(domainId).key}
              </span>
            )}
            {appliedTemplate && (
              <span className="h-5 px-2 rounded-[4px] bg-[#5E6AD2]/18 border border-[#5E6AD2]/35 text-[11px] text-[#B4BCF9] inline-flex items-center gap-1 truncate">
                <FileText className="w-3 h-3 shrink-0" />
                <span className="truncate">{appliedTemplate.name}</span>
                {appliedTemplate.subIssues.length > 0 && (
                  <span className="font-mono text-[10px] text-[#8A94F0] shrink-0">
                    +{appliedTemplate.subIssues.length}
                  </span>
                )}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? 'Collapse editor' : 'Expand editor'}
              aria-label={expanded ? 'Collapse modal' : 'Expand modal'}
              className="p-1.5 rounded-[5px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
            >
              {expanded ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-[5px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Inner Bordered Composer Card */}
        <div className="mx-3 mb-3 rounded-[9px] border border-white/[0.08] bg-[#191C26]/55">
          <div className="px-3.5 pt-3 pb-2 space-y-1.5">
            <input
              ref={titleInputRef}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Issue title"
              className="w-full bg-transparent text-[15px] font-semibold text-zinc-100 placeholder:text-muted focus:outline-none"
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add description..."
              rows={expanded ? 9 : 4}
              className="w-full bg-transparent text-[13px] text-zinc-300 placeholder:text-muted leading-relaxed resize-none focus:outline-none"
            />
          </div>

          {/* Bottom Property Chips + Create Action */}
          <div
            ref={toolbarRef}
            className="relative px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05]"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Template Chip */}
              <div className="relative">
                <button
                  type="button"
                  aria-label="Template"
                  title="Apply issue template (T / ⌥T)"
                  aria-expanded={openPopover === 'template'}
                  onClick={() =>
                    setOpenPopover((p) => (p === 'template' ? null : 'template'))
                  }
                  className={`h-7 px-2.5 rounded-[6px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    openPopover === 'template' || appliedTemplate
                      ? 'bg-[#5E6AD2]/15 border-[#5E6AD2]/40 text-[#C7CDFC]'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-300'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>{appliedTemplate ? appliedTemplate.name : 'Template'}</span>
                </button>

                {openPopover === 'template' && (
                  <SearchablePicker
                    ariaLabel="Select issue template"
                    placeholder="Search templates..."
                    emptyMessage="No issue templates yet"
                    onClose={closePopoverAndRefocus}
                    items={workspaceStore.issueTemplates.map((tpl, idx) => ({
                      id: tpl.id,
                      label: tpl.name,
                      sublabel:
                        tpl.subIssues.length > 0
                          ? `${tpl.subIssues.length} sub`
                          : undefined,
                      hotkey: idx < 9 ? String(idx + 1) : undefined,
                      icon: <FileText className="w-3.5 h-3.5 text-[#8A94F0] shrink-0" />,
                      isSelected: appliedTemplate?.id === tpl.id,
                    }))}
                    onSelect={(item) => {
                      const found = workspaceStore.issueTemplates.find(
                        (t) => t.id === item.id
                      );
                      if (found) applyTemplate(found);
                    }}
                    footer={
                      <button
                        type="button"
                        onClick={() => {
                          setOpenPopover(null);
                          workspaceStore.setTemplateManagerOpen(true, 'issue');
                        }}
                        className="text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
                      >
                        Manage templates...
                      </button>
                    }
                  />
                )}
              </div>

              {/* Status Chip */}
              <div className="relative">
                <button
                  type="button"
                  aria-label={`Status: ${selectedStatusDef.name}`}
                  title="Change status (S / ⌥S)"
                  aria-expanded={openPopover === 'status'}
                  onClick={() =>
                    setOpenPopover((p) => (p === 'status' ? null : 'status'))
                  }
                  className={`h-7 px-2.5 rounded-[6px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    openPopover === 'status'
                      ? 'bg-white/[0.1] border-white/[0.18] text-zinc-100'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-200'
                  }`}
                >
                  <StatusIcon
                    status={status}
                    category={selectedStatusDef.category}
                    color={selectedStatusDef.color}
                    startedProgress={workspaceStore.getStartedProgress(status)}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                  <span>{selectedStatusDef.name}</span>
                </button>

                {openPopover === 'status' && (
                  <SearchablePicker
                    ariaLabel="Select issue status"
                    placeholder="Search status..."
                    onClose={closePopoverAndRefocus}
                    items={workspaceStore.orderedWorkflowStatesForDomain(domainId).map((s, idx) => ({
                      id: s.id,
                      label: s.name,
                      sublabel: s.description,
                      hotkey: s.hotkey ?? (idx < 9 ? String(idx + 1) : undefined),
                      icon: (
                        <StatusIcon
                          status={s.id}
                          category={s.category}
                          color={s.color}
                          startedProgress={workspaceStore.getStartedProgress(s.id)}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                      ),
                      isSelected: s.id === status,
                    }))}
                    onSelect={(item) => setStatus(item.id as IssueStatus)}
                  />
                )}
              </div>

              {/* Priority Chip */}
              <div className="relative">
                <button
                  type="button"
                  aria-label={`Priority: ${PRIORITY_META[priority].label}`}
                  title="Change priority (P / ⌥P)"
                  aria-expanded={openPopover === 'priority'}
                  onClick={() =>
                    setOpenPopover((p) => (p === 'priority' ? null : 'priority'))
                  }
                  className={`h-7 px-2.5 rounded-[6px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    openPopover === 'priority'
                      ? 'bg-white/[0.1] border-white/[0.18] text-zinc-100'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-300'
                  }`}
                >
                  <PriorityIcon priority={priority} className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {priority === 'none'
                      ? 'Priority'
                      : PRIORITY_META[priority].label}
                  </span>
                </button>

                {openPopover === 'priority' && (
                  <SearchablePicker
                    ariaLabel="Select issue priority"
                    placeholder="Search priority..."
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

              {/* Project Chip */}
              <div className="relative">
                <button
                  type="button"
                  aria-label={`Project: ${selectedProject ? selectedProject.name : 'None'}`}
                  title="Pick project (⇧P / ⌥⇧P)"
                  aria-expanded={openPopover === 'project'}
                  onClick={() =>
                    setOpenPopover((p) => (p === 'project' ? null : 'project'))
                  }
                  className={`h-7 px-2.5 rounded-[6px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer max-w-[160px] ${
                    openPopover === 'project'
                      ? 'bg-white/[0.1] border-white/[0.18] text-zinc-100'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-300'
                  }`}
                >
                  {selectedProject ? (
                    <span
                      className="w-2 h-2 rounded-[2px] shrink-0"
                      style={{ backgroundColor: selectedProject.color }}
                    />
                  ) : (
                    <FolderKanban className="w-3.5 h-3.5 text-muted shrink-0" />
                  )}
                  <span className="truncate">
                    {selectedProject ? selectedProject.name : 'Project'}
                  </span>
                </button>

                {openPopover === 'project' && (
                  <SearchablePicker
                    ariaLabel="Select project"
                    placeholder="Search projects..."
                    onClose={closePopoverAndRefocus}
                    items={[
                      {
                        id: '__none__',
                        label: 'No project',
                        hotkey: '0',
                        icon: (
                          <FolderKanban className="w-3.5 h-3.5 text-muted shrink-0" />
                        ),
                        isSelected: projectId === null,
                      },
                      ...workspaceStore.activeProjects.map((proj, idx) => ({
                        id: proj.id,
                        label: proj.name,
                        hotkey: idx < 9 ? String(idx + 1) : undefined,
                        icon: (
                          <span
                            className="w-2 h-2 rounded-[2px] shrink-0"
                            style={{ backgroundColor: proj.color }}
                          />
                        ),
                        isSelected: proj.id === projectId,
                      })),
                    ]}
                    onSelect={(item) => {
                      const nextProjId = item.id === '__none__' ? null : item.id;
                      setProjectId(nextProjId);
                      setMilestoneId(null);
                      if (nextProjId) {
                        const proj = workspaceStore.projectsById.get(nextProjId);
                        const projDomainId = proj?.domainId ?? workspaceStore.defaultDomainId;
                        if (projDomainId !== domainId) {
                          setDomainId(projDomainId);
                          const curCat = workspaceStore.getStatusCategory(status);
                          setStatus(
                            workspaceStore.categoryDefaultStatusIdForDomain(projDomainId, curCat)
                          );
                          setLabels((prev) =>
                            prev.filter((id) => {
                              const lbl = workspaceStore.labelsById.get(id);
                              return lbl && isLabelVisibleInDomain(lbl, projDomainId);
                            })
                          );
                        }
                      }
                    }}
                  />
                )}
              </div>

              {/* Milestone Chip (when selected project has milestones) */}
              {selectedProject && selectedProject.milestones.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    aria-label={`Milestone: ${selectedMilestone ? selectedMilestone.title : 'None'}`}
                    title="Pick milestone (⇧M / ⌥⇧M)"
                    aria-expanded={openPopover === 'milestone'}
                    onClick={() =>
                      setOpenPopover((p) =>
                        p === 'milestone' ? null : 'milestone'
                      )
                    }
                    className={`h-7 px-2.5 rounded-[6px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer max-w-[140px] ${
                      openPopover === 'milestone'
                        ? 'bg-white/[0.1] border-white/[0.18] text-zinc-100'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-300'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span className="truncate">
                      {selectedMilestone ? selectedMilestone.title : 'Milestone'}
                    </span>
                  </button>

                  {openPopover === 'milestone' && (
                    <SearchablePicker
                      ariaLabel="Select milestone"
                      placeholder="Search milestones..."
                      onClose={closePopoverAndRefocus}
                      items={[
                        {
                          id: '__none__',
                          label: 'No milestone',
                          hotkey: '0',
                          icon: <Flag className="w-3.5 h-3.5 text-muted shrink-0" />,
                          isSelected: milestoneId === null,
                        },
                        ...selectedProject.milestones.map((ms, idx) => ({
                          id: ms.id,
                          label: ms.title,
                          hotkey: idx < 9 ? String(idx + 1) : undefined,
                          icon: (
                            <Flag className="w-3.5 h-3.5 text-[#7C86E8] shrink-0" />
                          ),
                          isSelected: ms.id === milestoneId,
                        })),
                      ]}
                      onSelect={(item) =>
                        setMilestoneId(item.id === '__none__' ? null : item.id)
                      }
                    />
                  )}
                </div>
              )}

              {/* Labels Chip */}
              <div className="relative">
                <button
                  type="button"
                  aria-label="Labels"
                  title="Pick labels (L / ⌥L)"
                  aria-expanded={openPopover === 'labels'}
                  onClick={() =>
                    setOpenPopover((p) => (p === 'labels' ? null : 'labels'))
                  }
                  className={`h-7 px-2.5 rounded-[6px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    openPopover === 'labels'
                      ? 'bg-white/[0.1] border-white/[0.18] text-zinc-100'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-300'
                  }`}
                >
                  {selectedLabelDefs.length > 0 ? (
                    <>
                      <span className="inline-flex items-center gap-1">
                        {selectedLabelDefs.slice(0, 3).map((lbl) => (
                          <span
                            key={lbl.id}
                            className="w-2 h-2 rounded-[2px]"
                            style={{ backgroundColor: lbl.color }}
                          />
                        ))}
                      </span>
                      <span>
                        {selectedLabelDefs.length === 1
                          ? selectedLabelDefs[0].name
                          : `${selectedLabelDefs.length} labels`}
                      </span>
                    </>
                  ) : (
                    <>
                      <Tag className="w-3.5 h-3.5 text-muted shrink-0" />
                      <span>Labels</span>
                    </>
                  )}
                </button>

                {openPopover === 'labels' && (
                  <SearchablePicker
                    ariaLabel="Select labels"
                    placeholder="Filter labels..."
                    emptyMessage="No matching labels"
                    multiSelect
                    showGroupHeaders
                    onClose={closePopoverAndRefocus}
                    items={workspaceStore.labelsForDomain('issue', domainId).map((lbl) => {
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
                    onSelect={(item) => toggleLabel(item.id)}
                  />
                )}
              </div>

              {/* Active Secondary Indicators */}
              {dueDateStr && (
                <button
                  type="button"
                  onClick={() =>
                    setOpenPopover((p) => (p === 'more' ? null : 'more'))
                  }
                  className="h-7 px-2 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] font-mono text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Calendar className="w-3 h-3 text-zinc-400" />
                  <span>{dueDateStr}</span>
                </button>
              )}

              {estimate !== null && (
                <button
                  type="button"
                  onClick={() =>
                    setOpenPopover((p) => (p === 'more' ? null : 'more'))
                  }
                  className="h-7 px-2 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] font-mono text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Gauge className="w-3 h-3 text-zinc-400" />
                  <span>{estimate}pt</span>
                </button>
              )}

              {/* More Properties (...) */}
              <div className="relative">
                <button
                  type="button"
                  aria-label="More properties"
                  title="Due date, Estimate"
                  aria-expanded={openPopover === 'more'}
                  onClick={() =>
                    setOpenPopover((p) => (p === 'more' ? null : 'more'))
                  }
                  className={`h-7 w-7 rounded-[6px] border inline-flex items-center justify-center transition-colors cursor-pointer ${
                    openPopover === 'more'
                      ? 'bg-white/[0.1] border-white/[0.18] text-zinc-100'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>

                {openPopover === 'more' && (() => {
                  const parsedDue = dueDateQuery.trim()
                    ? parseNaturalDate(dueDateQuery)
                    : null;
                  const currentDueFormatted = dueDateStr
                    ? (() => {
                        const d = dateFromLocalStr(dueDateStr);
                        return d ? formatDateWithWeekday(d.getTime()) : dueDateStr;
                      })()
                    : null;
                  return (
                    <div
                      role="dialog"
                      aria-label="More issue properties"
                      className="absolute left-0 bottom-full mb-1.5 z-30 w-[280px] p-3 rounded-[10px] bg-[#1C1C21] border border-white/[0.12] cadence-overlay space-y-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-zinc-400">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="w-3 h-3" />
                            <span>Due date</span>
                          </span>
                          {dueDateStr && (
                            <button
                              type="button"
                              onClick={() => {
                                setDueDateStr('');
                                setDueDateQuery('');
                              }}
                              className="text-muted hover:text-zinc-200 cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 h-7 px-2 rounded-[6px] bg-[#0E0E10] border border-white/[0.08] focus-within:border-[#5E6AD2]/60">
                          <span className="inline-flex items-center justify-center w-4 h-4 rounded-[3px] bg-white/[0.07] font-mono text-[9px] text-zinc-300 shrink-0">
                            D
                          </span>
                          <input
                            type="text"
                            aria-label="Due date"
                            value={dueDateQuery}
                            onChange={(e) => setDueDateQuery(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && parsedDue) {
                                e.preventDefault();
                                e.stopPropagation();
                                setDueDateStr(parsedDue.dateStr);
                                setDueDateQuery('');
                                setShowDueCalendar(false);
                              }
                            }}
                            placeholder={currentDueFormatted ?? 'e.g. "next mon", "tomorrow"'}
                            className="flex-1 min-w-0 bg-transparent text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
                          />
                        </div>

                        {parsedDue && (
                          <button
                            type="button"
                            onClick={() => {
                              setDueDateStr(parsedDue.dateStr);
                              setDueDateQuery('');
                              setShowDueCalendar(false);
                            }}
                            className="w-full h-8 px-2 rounded-[6px] bg-white/[0.07] hover:bg-white/[0.11] flex items-center justify-between gap-2 text-[11px] cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5 text-zinc-100 font-medium truncate">
                              <Calendar className="w-3 h-3 text-zinc-300 shrink-0" />
                              <span className="truncate">{parsedDue.formatted}</span>
                            </span>
                            <span className="text-muted shrink-0">{parsedDue.relative}</span>
                          </button>
                        )}

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDueDateStr(toDateInputValue(Date.now()));
                              setDueDateQuery('');
                            }}
                            className="h-6 px-2 rounded-[4px] bg-white/[0.04] hover:bg-white/[0.08] text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                          >
                            Today
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDueDateStr(
                                toDateInputValue(Date.now() + 24 * 3600 * 1000)
                              );
                              setDueDateQuery('');
                            }}
                            className="h-6 px-2 rounded-[4px] bg-white/[0.04] hover:bg-white/[0.08] text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                          >
                            Tomorrow
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowDueCalendar((v) => !v)}
                            className="ml-auto h-6 px-2 rounded-[4px] bg-white/[0.04] hover:bg-white/[0.08] text-[11px] text-zinc-300 hover:text-zinc-100 cursor-pointer"
                          >
                            {showDueCalendar ? 'Hide' : 'Calendar'}
                          </button>
                        </div>

                        {showDueCalendar && (
                          <div className="pt-1 border-t border-white/[0.06]">
                            <CalendarMonthGrid
                              selectedDateStr={dueDateStr}
                              onSelectDate={(_ts, ds) => {
                                setDueDateStr(ds);
                                setDueDateQuery('');
                                setShowDueCalendar(false);
                              }}
                              onClear={
                                dueDateStr
                                  ? () => {
                                      setDueDateStr('');
                                      setDueDateQuery('');
                                      setShowDueCalendar(false);
                                    }
                                  : undefined
                              }
                            />
                          </div>
                        )}
                      </div>

                    <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                      <div className="text-[11px] text-zinc-400 inline-flex items-center gap-1.5">
                        <Gauge className="w-3 h-3" />
                        <span>Estimate</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEstimate(null)}
                          className={`h-6 px-2 rounded-[4px] text-[11px] cursor-pointer ${
                            estimate === null
                              ? 'bg-[#5E6AD2]/25 text-zinc-100'
                              : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          None
                        </button>
                        {ESTIMATE_POINTS.map((pt) => (
                          <button
                            key={pt}
                            type="button"
                            onClick={() => setEstimate(pt)}
                            className={`h-6 px-2 rounded-[4px] font-mono text-[11px] cursor-pointer ${
                              estimate === pt
                                ? 'bg-[#5E6AD2]/25 text-zinc-100'
                                : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {pt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  );
                })()}
              </div>
            </div>

            {/* Right Action Cluster */}
            <div className="flex items-center gap-2.5 ml-auto">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={createMore}
                  onChange={(e) => setCreateMore(e.target.checked)}
                  className="rounded border-white/20 bg-transparent accent-[#5E6AD2]"
                />
                <span>Create more</span>
              </label>

              <button
                type="button"
                onClick={submit}
                disabled={!title.trim()}
                className="h-7 px-3 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] disabled:opacity-40 disabled:pointer-events-none text-[12px] font-medium text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Create issue</span>
                <span className="font-mono text-[10px] text-white/75">⌘↵</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
