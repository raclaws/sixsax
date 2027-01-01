import { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  ChevronDown,
  Copy,
  FileText,
  FolderKanban,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CURATED_COLORS,
  ESTIMATE_POINTS,
  PRIORITY_META,
} from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import {
  IssuePriority,
  IssueStatus,
  IssueTemplateSubIssueStub,
  ProjectStatus,
  ProjectTemplateIssueStub,
  ProjectTemplateMilestoneStub,
} from '../types/issue';
import { PriorityIcon, ProjectStatusIcon, StatusIcon } from './Icons';
import { SearchablePicker } from './SearchablePicker';
import { ColorSwatchPicker, CompactSelect, getNormalizedShortcutKey } from './ui/SharedPrimitives';

interface TemplatesManagerModalProps {
  onClose: () => void;
  embedded?: boolean;
}

type OpenPicker =
  | 'itStatus'
  | 'itPriority'
  | 'itProject'
  | 'itEstimate'
  | 'ptStatus'
  | 'ptPriority'
  | null;

const PRIORITIES: IssuePriority[] = ['urgent', 'high', 'medium', 'low', 'none'];

function isEditableEl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export const TemplatesManagerModal = observer(function TemplatesManagerModal({
  onClose,
  embedded = false,
}: TemplatesManagerModalProps) {
  const activeTab = workspaceStore.templateManagerTab;
  const dialogRef = useRef<HTMLDivElement>(null);
  const [openPicker, setOpenPicker] = useState<OpenPicker>(null);

  // Issue template editor state
  const [selectedIssueTplId, setSelectedIssueTplId] = useState<string | null>(
    workspaceStore.issueTemplates[0]?.id ?? null
  );
  const [itName, setItName] = useState('');
  const [itDomainId, setItDomainId] = useState<string>('');
  const [itPrefix, setItPrefix] = useState('');
  const [itDesc, setItDesc] = useState('');
  const [itStatus, setItStatus] = useState<IssueStatus>(
    workspaceStore.defaultIssueStatusId
  );
  const [itPriority, setItPriority] = useState<IssuePriority>('medium');
  const [itProjectId, setItProjectId] = useState<string | null>(null);
  const [itEstimate, setItEstimate] = useState<number | null>(null);
  const [itLabels, setItLabels] = useState<string[]>([]);
  const [itSubIssues, setItSubIssues] = useState<IssueTemplateSubIssueStub[]>([]);
  const [newSubTitle, setNewSubTitle] = useState('');

  // Project template editor state
  const [selectedProjectTplId, setSelectedProjectTplId] = useState<string | null>(
    workspaceStore.projectTemplates[0]?.id ?? null
  );
  const [ptName, setPtName] = useState('');
  const [ptDomainId, setPtDomainId] = useState<string>('');
  const [ptDesc, setPtDesc] = useState('');
  const [ptOverview, setPtOverview] = useState('');
  const [ptColor, setPtColor] = useState(CURATED_COLORS[0]);
  const [ptStatus, setPtStatus] = useState<ProjectStatus>('planned');
  const [ptPriority, setPtPriority] = useState<IssuePriority>('medium');
  const [ptLabels, setPtLabels] = useState<string[]>([]);
  const [ptMilestones, setPtMilestones] = useState<ProjectTemplateMilestoneStub[]>([]);
  const [ptStarterIssues, setPtStarterIssues] = useState<ProjectTemplateIssueStub[]>([]);
  const [newMsTitle, setNewMsTitle] = useState('');
  const [newStarterTitle, setNewStarterTitle] = useState('');

  const closePickerAndRefocus = () => {
    setOpenPicker(null);
    queueMicrotask(() => dialogRef.current?.focus());
  };

  useEffect(() => {
    setOpenPicker(null);
  }, [activeTab]);

  useEffect(() => {
    const tpl = workspaceStore.issueTemplates.find(
      (t) => t.id === selectedIssueTplId
    );
    if (tpl) {
      setItName(tpl.name);
      setItDomainId(tpl.domainId ?? '');
      setItPrefix(tpl.titlePrefix ?? '');
      setItDesc(tpl.description);
      setItStatus(tpl.status);
      setItPriority(tpl.priority);
      setItProjectId(tpl.projectId);
      setItEstimate(tpl.estimate);
      setItLabels([...tpl.labels]);
      setItSubIssues(tpl.subIssues.map((s) => ({ ...s })));
    } else if (selectedIssueTplId === null) {
      setItName('');
      setItDomainId('');
      setItPrefix('');
      setItDesc('');
      setItStatus(workspaceStore.defaultIssueStatusId);
      setItPriority('medium');
      setItProjectId(null);
      setItEstimate(null);
      setItLabels([]);
      setItSubIssues([]);
    }
  }, [selectedIssueTplId, workspaceStore.issueTemplates]);

  useEffect(() => {
    const tpl = workspaceStore.projectTemplates.find(
      (t) => t.id === selectedProjectTplId
    );
    if (tpl) {
      setPtName(tpl.name);
      setPtDomainId(tpl.domainId ?? '');
      setPtDesc(tpl.description);
      setPtOverview(tpl.overview);
      setPtColor(tpl.color);
      setPtStatus(tpl.status);
      setPtPriority(tpl.priority);
      setPtLabels([...tpl.labels]);
      setPtMilestones(tpl.milestones.map((m) => ({ ...m })));
      setPtStarterIssues(tpl.starterIssues.map((s) => ({ ...s })));
    } else if (selectedProjectTplId === null) {
      setPtName('');
      setPtDomainId('');
      setPtDesc('');
      setPtOverview('');
      setPtColor(CURATED_COLORS[0]);
      setPtStatus('planned');
      setPtPriority('medium');
      setPtLabels([]);
      setPtMilestones([]);
      setPtStarterIssues([]);
    }
  }, [selectedProjectTplId, workspaceStore.projectTemplates]);

  const handleSaveIssueTemplate = () => {
    if (!itName.trim()) return;
    const saved = workspaceStore.upsertIssueTemplate({
      id: selectedIssueTplId ?? undefined,
      name: itName.trim(),
      domainId: itDomainId || null,
      titlePrefix: itPrefix || undefined,
      description: itDesc,
      status: itStatus,
      priority: itPriority,
      projectId: itProjectId,
      labels: itLabels,
      estimate: itEstimate,
      subIssues: itSubIssues,
    });
    setSelectedIssueTplId(saved.id);
  };

  const handleSaveProjectTemplate = () => {
    if (!ptName.trim()) return;
    const saved = workspaceStore.upsertProjectTemplate({
      id: selectedProjectTplId ?? undefined,
      name: ptName.trim(),
      domainId: ptDomainId || null,
      color: ptColor,
      description: ptDesc,
      overview: ptOverview,
      status: ptStatus,
      priority: ptPriority,
      labels: ptLabels,
      milestones: ptMilestones,
      starterIssues: ptStarterIssues,
    });
    setSelectedProjectTplId(saved.id);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (openPicker) {
        closePickerAndRefocus();
        return;
      }
      if (isEditableEl(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
        dialogRef.current?.focus();
        return;
      }
      onClose();
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (activeTab === 'issue') handleSaveIssueTemplate();
      else handleSaveProjectTemplate();
      return;
    }

    const key = getNormalizedShortcutKey(e);
    const inEditable = isEditableEl(e.target);

    if (e.altKey && !e.metaKey && !e.ctrlKey) {
      if (activeTab === 'issue') {
        if (key === 's') { e.preventDefault(); e.stopPropagation(); setOpenPicker('itStatus'); return; }
        if (key === 'p') { e.preventDefault(); e.stopPropagation(); setOpenPicker('itPriority'); return; }
        if (key === 'o') { e.preventDefault(); e.stopPropagation(); setOpenPicker('itProject'); return; }
        if (key === 'e') { e.preventDefault(); e.stopPropagation(); setOpenPicker('itEstimate'); return; }
      } else {
        if (key === 's') { e.preventDefault(); e.stopPropagation(); setOpenPicker('ptStatus'); return; }
        if (key === 'p') { e.preventDefault(); e.stopPropagation(); setOpenPicker('ptPriority'); return; }
      }
      return;
    }

    if (!inEditable && !e.metaKey && !e.ctrlKey && !e.altKey && !openPicker) {
      if (activeTab === 'issue') {
        if (key === 's') { e.preventDefault(); e.stopPropagation(); setOpenPicker('itStatus'); return; }
        if (key === 'p') { e.preventDefault(); e.stopPropagation(); setOpenPicker('itPriority'); return; }
        if (key === 'o') { e.preventDefault(); e.stopPropagation(); setOpenPicker('itProject'); return; }
        if (key === 'e') { e.preventDefault(); e.stopPropagation(); setOpenPicker('itEstimate'); return; }
      } else {
        if (key === 's') { e.preventDefault(); e.stopPropagation(); setOpenPicker('ptStatus'); return; }
        if (key === 'p') { e.preventDefault(); e.stopPropagation(); setOpenPicker('ptPriority'); return; }
      }
    }
  };

  const domains = workspaceStore.orderedDomains;
  const effectiveItDomainId = itDomainId || workspaceStore.defaultDomainId;
  const itWorkflowStates = itDomainId
    ? workspaceStore.orderedWorkflowStatesForDomain(effectiveItDomainId)
    : workspaceStore.orderedWorkflowStatesForDomain(workspaceStore.defaultDomainId);
  const itAvailableProjects = itDomainId
    ? workspaceStore.activeProjects.filter((p) => p.domainId === itDomainId)
    : workspaceStore.activeProjects;
  const itAvailableLabels = itDomainId
    ? workspaceStore.labelsForDomain('issue', itDomainId)
    : workspaceStore.issueLabels;
  const itStatusDef = workspaceStore.getStatusDef(itStatus);
  const itProject = itProjectId ? workspaceStore.projectsById.get(itProjectId) : null;
  const ptStatusLabel = workspaceStore.getProjectStatusDef(ptStatus).name;

  const handleIssueTemplateDomainChange = (nextDomainId: string) => {
    setItDomainId(nextDomainId);
    const targetDomainId = nextDomainId || workspaceStore.defaultDomainId;
    const currentDef = workspaceStore.getStatusDef(itStatus);
    const domainStates = workspaceStore.orderedWorkflowStatesForDomain(targetDomainId);
    if (!domainStates.some((s) => s.id === itStatus)) {
      const mappedId = workspaceStore.categoryDefaultStatusIdForDomain(
        targetDomainId,
        currentDef.category
      );
      if (mappedId) setItStatus(mappedId);
    }
    if (nextDomainId && itProjectId) {
      const proj = workspaceStore.projectsById.get(itProjectId);
      if (proj && proj.domainId !== nextDomainId) {
        setItProjectId(null);
      }
    }
    if (nextDomainId) {
      const allowedLabelIds = new Set(
        workspaceStore.labelsForDomain('issue', nextDomainId).map((l) => l.id)
      );
      setItLabels((prev) => prev.filter((id) => allowedLabelIds.has(id)));
    }
  };

  const handleProjectTemplateDomainChange = (nextDomainId: string) => {
    setPtDomainId(nextDomainId);
    if (nextDomainId) {
      const allowedLabelIds = new Set(
        workspaceStore.labelsForDomain('project', nextDomainId).map((l) => l.id)
      );
      setPtLabels((prev) => prev.filter((id) => allowedLabelIds.has(id)));
    }
  };

  const content = (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role={embedded ? undefined : 'dialog'}
      aria-label={embedded ? undefined : 'Manage templates'}
      onKeyDown={handleKeyDown}
      className={
        embedded
          ? 'flex-1 flex flex-col min-h-0 focus:outline-none'
          : 'w-full max-w-[840px] h-[78vh] mx-4 rounded-[12px] bg-[#151821] border border-white/[0.11] cadence-overlay cadence-overlay-in flex flex-col overflow-hidden focus:outline-none'
      }
    >
      {/* Header / Tab strip */}
      <div className="px-4 h-12 border-b border-white/[0.06] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          {!embedded && (
            <span className="text-[13px] font-semibold text-zinc-100">
              Templates
            </span>
          )}
          <div
            role="tablist"
            aria-label="Template types"
            className="flex items-center p-0.5 rounded-[6px] bg-[#0B0C0F] border border-white/[0.07]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'issue'}
              onClick={() => workspaceStore.setTemplateManagerOpen(true, 'issue')}
              className={`h-6 px-2.5 rounded-[4px] inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer ${
                activeTab === 'issue'
                  ? 'bg-white/[0.1] text-zinc-100'
                  : 'text-muted hover:text-zinc-300'
              }`}
            >
              <FileText className="w-3 h-3" />
              <span>Issue templates</span>
              <span className="font-mono text-[10px] text-muted">
                {workspaceStore.issueTemplates.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'project'}
              onClick={() => workspaceStore.setTemplateManagerOpen(true, 'project')}
              className={`h-6 px-2.5 rounded-[4px] inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer ${
                activeTab === 'project'
                  ? 'bg-white/[0.1] text-zinc-100'
                  : 'text-muted hover:text-zinc-300'
              }`}
            >
              <FolderKanban className="w-3 h-3" />
              <span>Project templates</span>
              <span className="font-mono text-[10px] text-muted">
                {workspaceStore.projectTemplates.length}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-[11px] text-muted">
            ⌥S / ⌥P · ⌘↵ Save
          </span>
          {!embedded && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close templates manager"
              className="p-1.5 rounded-[5px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      {activeTab === 'issue' ? (
        <div className="flex-1 flex min-h-0">
          {/* Left Template List */}
          <div className="w-[220px] shrink-0 border-r border-white/[0.06] bg-[#111318] flex flex-col">
            <div className="p-2.5 border-b border-white/[0.06]">
              <button
                type="button"
                onClick={() => setSelectedIssueTplId(null)}
                className="w-full h-7 px-2.5 rounded-[6px] bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-[12px] text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New issue template</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {workspaceStore.issueTemplates.length === 0 ? (
                <p className="px-2.5 py-6 text-[11px] text-muted text-center">
                  No issue templates yet.
                </p>
              ) : (
                workspaceStore.issueTemplates.map((tpl) => {
                  const active = tpl.id === selectedIssueTplId;
                  return (
                    <div
                      key={tpl.id}
                      className={`rounded-[6px] px-2 py-1.5 flex items-center justify-between gap-1.5 ${
                        active ? 'bg-white/[0.09] text-zinc-100' : 'text-zinc-300 hover:bg-white/[0.04]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedIssueTplId(tpl.id)}
                        className="flex-1 min-w-0 text-left text-[12px] truncate cursor-pointer"
                      >
                        {tpl.name}
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          title="Duplicate template"
                          aria-label={`Duplicate ${tpl.name}`}
                          onClick={() => {
                            const copy = workspaceStore.duplicateIssueTemplate(tpl.id);
                            if (copy) setSelectedIssueTplId(copy.id);
                          }}
                          className="p-1 rounded text-muted hover:text-zinc-200 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Delete template"
                          aria-label={`Delete ${tpl.name}`}
                          onClick={() => {
                            workspaceStore.deleteIssueTemplate(tpl.id);
                            if (selectedIssueTplId === tpl.id) {
                              setSelectedIssueTplId(null);
                            }
                          }}
                          className="p-1 rounded text-muted hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Editor */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-muted">Template name</span>
                <input
                  type="text"
                  value={itName}
                  onChange={(e) => setItName(e.target.value)}
                  placeholder="e.g. Bug report"
                  className="w-full h-8 px-2.5 rounded-[6px] bg-[#0B0C0F] border border-white/[0.08] text-[13px] text-zinc-100 placeholder:text-muted focus:outline-none focus:border-[#5E6AD2]/70"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-muted">Title prefix</span>
                <input
                  type="text"
                  value={itPrefix}
                  onChange={(e) => setItPrefix(e.target.value)}
                  placeholder="e.g. [Bug] "
                  className="w-full h-8 px-2.5 rounded-[6px] bg-[#0B0C0F] border border-white/[0.08] text-[13px] text-zinc-100 placeholder:text-muted focus:outline-none focus:border-[#5E6AD2]/70"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-end gap-2.5">
              {domains.length > 1 && (
                <div className="space-y-1">
                  <span className="text-[11px] text-muted block">Domain</span>
                  <CompactSelect
                    ariaLabel="Issue template domain"
                    value={itDomainId}
                    onChange={handleIssueTemplateDomainChange}
                    buttonClassName="h-8 text-[12px]"
                    options={[
                      { value: '', label: 'Shared (all domains)' },
                      ...domains.map((d) => ({ value: d.id, label: d.name })),
                    ]}
                  />
                </div>
              )}

              {/* Status Picker */}
              <div className="relative space-y-1">
                <span className="text-[11px] text-muted block">Status</span>
                <button
                  type="button"
                  aria-label="Template default status"
                  onClick={() => setOpenPicker((p) => (p === 'itStatus' ? null : 'itStatus'))}
                  className="h-8 px-2.5 rounded-[6px] bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.08] inline-flex items-center gap-1.5 text-[12px] text-zinc-200 cursor-pointer"
                >
                  <StatusIcon
                    status={itStatus}
                    category={itStatusDef.category}
                    color={itStatusDef.color}
                    startedProgress={workspaceStore.getStartedProgress(itStatus)}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                  <span>{itStatusDef.name}</span>
                  <ChevronDown className="w-3 h-3 text-muted" />
                </button>
                {openPicker === 'itStatus' && (
                  <SearchablePicker
                    ariaLabel="Select template default status"
                    placeholder="Search status..."
                    direction="down"
                    widthClassName="w-56"
                    items={itWorkflowStates.map((s) => ({
                      id: s.id,
                      label: s.name,
                      sublabel: s.description,
                      icon: (
                        <StatusIcon
                          status={s.id}
                          category={s.category}
                          color={s.color}
                          startedProgress={workspaceStore.getStartedProgress(s.id)}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                      ),
                      isSelected: itStatus === s.id,
                    }))}
                    onSelect={(item) => setItStatus(item.id as IssueStatus)}
                    onClose={closePickerAndRefocus}
                  />
                )}
              </div>

              {/* Priority Picker */}
              <div className="relative space-y-1">
                <span className="text-[11px] text-muted block">Priority</span>
                <button
                  type="button"
                  aria-label="Template default priority"
                  onClick={() => setOpenPicker((p) => (p === 'itPriority' ? null : 'itPriority'))}
                  className="h-8 px-2.5 rounded-[6px] bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.08] inline-flex items-center gap-1.5 text-[12px] text-zinc-200 cursor-pointer"
                >
                  <PriorityIcon priority={itPriority} className="w-3.5 h-3.5 shrink-0" />
                  <span>{PRIORITY_META[itPriority].label}</span>
                  <ChevronDown className="w-3 h-3 text-muted" />
                </button>
                {openPicker === 'itPriority' && (
                  <SearchablePicker
                    ariaLabel="Select template default priority"
                    placeholder="Search priority..."
                    direction="down"
                    widthClassName="w-48"
                    items={PRIORITIES.map((p) => ({
                      id: p,
                      label: PRIORITY_META[p].label,
                      hotkey: PRIORITY_META[p].hotkey,
                      icon: <PriorityIcon priority={p} className="w-3.5 h-3.5 shrink-0" />,
                      isSelected: itPriority === p,
                    }))}
                    onSelect={(item) => setItPriority(item.id as IssuePriority)}
                    onClose={closePickerAndRefocus}
                  />
                )}
              </div>

              {/* Project Picker */}
              <div className="relative space-y-1">
                <span className="text-[11px] text-muted block">Project</span>
                <button
                  type="button"
                  aria-label="Template default project"
                  onClick={() => setOpenPicker((p) => (p === 'itProject' ? null : 'itProject'))}
                  className="h-8 px-2.5 rounded-[6px] bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.08] inline-flex items-center gap-1.5 text-[12px] text-zinc-200 cursor-pointer max-w-[200px]"
                >
                  {itProject ? (
                    <span
                      className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                      style={{ backgroundColor: itProject.color }}
                    />
                  ) : null}
                  <span className="truncate">{itProject?.name ?? 'No project'}</span>
                  <ChevronDown className="w-3 h-3 text-muted shrink-0" />
                </button>
                {openPicker === 'itProject' && (
                  <SearchablePicker
                    ariaLabel="Select template default project"
                    placeholder="Search project..."
                    direction="down"
                    widthClassName="w-60"
                    items={[
                      {
                        id: '__none__',
                        label: 'No project',
                        hotkey: '0',
                        isSelected: itProjectId === null,
                      },
                      ...itAvailableProjects.map((p, idx) => ({
                        id: p.id,
                        label: p.name,
                        hotkey: idx < 9 ? String(idx + 1) : undefined,
                        icon: (
                          <span
                            className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                            style={{ backgroundColor: p.color }}
                          />
                        ),
                        isSelected: itProjectId === p.id,
                      })),
                    ]}
                    onSelect={(item) =>
                      setItProjectId(item.id === '__none__' ? null : item.id)
                    }
                    onClose={closePickerAndRefocus}
                  />
                )}
              </div>

              {/* Estimate Picker */}
              <div className="relative space-y-1">
                <span className="text-[11px] text-muted block">Estimate</span>
                <button
                  type="button"
                  aria-label="Template default estimate"
                  onClick={() => setOpenPicker((p) => (p === 'itEstimate' ? null : 'itEstimate'))}
                  className="h-8 px-2.5 rounded-[6px] bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.08] inline-flex items-center gap-1.5 text-[12px] text-zinc-200 cursor-pointer"
                >
                  <span>{itEstimate ? `${itEstimate} pt` : 'None'}</span>
                  <ChevronDown className="w-3 h-3 text-muted" />
                </button>
                {openPicker === 'itEstimate' && (
                  <SearchablePicker
                    ariaLabel="Select template default estimate"
                    placeholder="Estimate..."
                    direction="down"
                    widthClassName="w-40"
                    items={[
                      { id: '__none__', label: 'None', hotkey: '0', isSelected: itEstimate === null },
                      ...ESTIMATE_POINTS.map((pt) => ({
                        id: String(pt),
                        label: `${pt} pt`,
                        hotkey: String(pt),
                        isSelected: itEstimate === pt,
                      })),
                    ]}
                    onSelect={(item) =>
                      setItEstimate(item.id === '__none__' ? null : Number(item.id))
                    }
                    onClose={closePickerAndRefocus}
                  />
                )}
              </div>
            </div>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-muted">
                Description / checklist body
              </span>
              <textarea
                value={itDesc}
                onChange={(e) => setItDesc(e.target.value)}
                rows={5}
                placeholder="Default markdown description or checklist..."
                className="w-full p-2.5 rounded-[6px] bg-[#0B0C0F] border border-white/[0.08] text-[12px] text-zinc-200 placeholder:text-muted focus:outline-none focus:border-[#5E6AD2]/70 resize-y"
              />
            </label>

            {itAvailableLabels.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-muted block">Labels</span>
                <div className="flex flex-wrap gap-1.5">
                  {itAvailableLabels.map((lbl) => {
                    const active = itLabels.includes(lbl.id);
                    return (
                      <button
                        key={lbl.id}
                        type="button"
                        onClick={() =>
                          setItLabels((prev) =>
                            active ? prev.filter((id) => id !== lbl.id) : [...prev, lbl.id]
                          )
                        }
                        className={`h-6 px-2 rounded-[5px] border inline-flex items-center gap-1.5 text-[11px] cursor-pointer ${
                          active
                            ? 'bg-[#5E6AD2]/20 border-[#5E6AD2]/50 text-zinc-100'
                            : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-[2px]"
                          style={{ backgroundColor: lbl.color }}
                        />
                        <span>{lbl.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sub-issue stubs */}
            <div className="space-y-2 pt-2 border-t border-white/[0.06]">
              <span className="text-[11px] font-medium text-muted block">
                Sub-issue stubs ({itSubIssues.length})
              </span>
              <div className="space-y-1">
                {itSubIssues.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 px-2.5 h-7 rounded-[5px] bg-[#0B0C0F] border border-white/[0.06] text-[12px] text-zinc-200"
                  >
                    <span className="truncate">{sub.title}</span>
                    <button
                      type="button"
                      aria-label={`Remove sub-issue ${sub.title}`}
                      onClick={() =>
                        setItSubIssues((prev) => prev.filter((s) => s.id !== sub.id))
                      }
                      className="text-muted hover:text-red-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newSubTitle}
                  onChange={(e) => setNewSubTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newSubTitle.trim()) {
                      e.preventDefault();
                      setItSubIssues((prev) => [
                        ...prev,
                        { id: `st_${Date.now().toString(36)}`, title: newSubTitle.trim() },
                      ]);
                      setNewSubTitle('');
                    }
                  }}
                  placeholder="Add sub-issue title..."
                  className="flex-1 h-7 px-2.5 rounded-[5px] bg-[#0B0C0F] border border-white/[0.08] text-[12px] text-zinc-200 placeholder:text-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newSubTitle.trim()) return;
                    setItSubIssues((prev) => [
                      ...prev,
                      { id: `st_${Date.now().toString(36)}`, title: newSubTitle.trim() },
                    ]);
                    setNewSubTitle('');
                  }}
                  className="h-7 px-2.5 rounded-[5px] bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] text-zinc-200 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
              {selectedIssueTplId ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    workspaceStore.openQuickCreateWithTemplate(selectedIssueTplId);
                  }}
                  className="h-8 px-3 rounded-[6px] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[12px] text-zinc-200 cursor-pointer"
                >
                  Use template
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={!itName.trim()}
                onClick={handleSaveIssueTemplate}
                className="h-8 px-3.5 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] disabled:opacity-40 disabled:pointer-events-none text-[12px] font-medium text-white cursor-pointer"
              >
                Save template
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0">
          {/* Left Project Template List */}
          <div className="w-[220px] shrink-0 border-r border-white/[0.06] bg-[#111318] flex flex-col">
            <div className="p-2.5 border-b border-white/[0.06]">
              <button
                type="button"
                onClick={() => setSelectedProjectTplId(null)}
                className="w-full h-7 px-2.5 rounded-[6px] bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-[12px] text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New project template</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {workspaceStore.projectTemplates.length === 0 ? (
                <p className="px-2.5 py-6 text-[11px] text-muted text-center">
                  No project templates yet.
                </p>
              ) : (
                workspaceStore.projectTemplates.map((tpl) => {
                  const active = tpl.id === selectedProjectTplId;
                  return (
                    <div
                      key={tpl.id}
                      className={`rounded-[6px] px-2 py-1.5 flex items-center justify-between gap-1.5 ${
                        active ? 'bg-white/[0.09] text-zinc-100' : 'text-zinc-300 hover:bg-white/[0.04]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedProjectTplId(tpl.id)}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left text-[12px] cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: tpl.color }}
                        />
                        <span className="truncate">{tpl.name}</span>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          title="Duplicate project template"
                          aria-label={`Duplicate ${tpl.name}`}
                          onClick={() => {
                            const copy = workspaceStore.duplicateProjectTemplate(tpl.id);
                            if (copy) setSelectedProjectTplId(copy.id);
                          }}
                          className="p-1 rounded text-muted hover:text-zinc-200 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Delete project template"
                          aria-label={`Delete ${tpl.name}`}
                          onClick={() => {
                            workspaceStore.deleteProjectTemplate(tpl.id);
                            if (selectedProjectTplId === tpl.id) {
                              setSelectedProjectTplId(null);
                            }
                          }}
                          className="p-1 rounded text-muted hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Project Template Editor */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-muted">Template name</span>
                <input
                  type="text"
                  value={ptName}
                  onChange={(e) => setPtName(e.target.value)}
                  placeholder="e.g. Product launch"
                  className="w-full h-8 px-2.5 rounded-[6px] bg-[#0B0C0F] border border-white/[0.08] text-[13px] text-zinc-100 placeholder:text-muted focus:outline-none focus:border-[#5E6AD2]/70"
                />
              </label>
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-muted block">Color</span>
                <div className="h-8 flex items-center">
                  <ColorSwatchPicker
                    value={ptColor}
                    onChange={setPtColor}
                    ariaLabelPrefix="Template color"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2.5">
              {domains.length > 1 && (
                <div className="space-y-1">
                  <span className="text-[11px] text-muted block">Domain</span>
                  <CompactSelect
                    ariaLabel="Project template domain"
                    value={ptDomainId}
                    onChange={handleProjectTemplateDomainChange}
                    buttonClassName="h-8 text-[12px]"
                    options={[
                      { value: '', label: 'Shared (all domains)' },
                      ...domains.map((d) => ({ value: d.id, label: d.name })),
                    ]}
                  />
                </div>
              )}

              {/* Project Template Status Picker */}
              <div className="relative space-y-1">
                <span className="text-[11px] text-muted block">Status</span>
                <button
                  type="button"
                  aria-label="Project template status"
                  onClick={() => setOpenPicker((p) => (p === 'ptStatus' ? null : 'ptStatus'))}
                  className="h-8 px-2.5 rounded-[6px] bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.08] inline-flex items-center gap-1.5 text-[12px] text-zinc-200 cursor-pointer"
                >
                  <ProjectStatusIcon status={ptStatus} className="w-3.5 h-3.5 shrink-0" />
                  <span>{ptStatusLabel}</span>
                  <ChevronDown className="w-3 h-3 text-muted" />
                </button>
                {openPicker === 'ptStatus' && (
                  <SearchablePicker
                    ariaLabel="Select project template status"
                    placeholder="Search status..."
                    direction="down"
                    widthClassName="w-52"
                    items={workspaceStore.orderedProjectStatuses.map((s) => ({
                      id: s.id,
                      label: s.name,
                      sublabel: s.description,
                      icon: (
                        <ProjectStatusIcon
                          status={s.id}
                          category={s.category}
                          color={s.color}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                      ),
                      isSelected: ptStatus === s.id,
                    }))}
                    onSelect={(item) => setPtStatus(item.id as ProjectStatus)}
                    onClose={closePickerAndRefocus}
                  />
                )}
              </div>

              {/* Project Template Priority Picker */}
              <div className="relative space-y-1">
                <span className="text-[11px] text-muted block">Priority</span>
                <button
                  type="button"
                  aria-label="Project template priority"
                  onClick={() => setOpenPicker((p) => (p === 'ptPriority' ? null : 'ptPriority'))}
                  className="h-8 px-2.5 rounded-[6px] bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.08] inline-flex items-center gap-1.5 text-[12px] text-zinc-200 cursor-pointer"
                >
                  <PriorityIcon priority={ptPriority} className="w-3.5 h-3.5 shrink-0" />
                  <span>{PRIORITY_META[ptPriority].label}</span>
                  <ChevronDown className="w-3 h-3 text-muted" />
                </button>
                {openPicker === 'ptPriority' && (
                  <SearchablePicker
                    ariaLabel="Select project template priority"
                    placeholder="Search priority..."
                    direction="down"
                    widthClassName="w-48"
                    items={PRIORITIES.map((p) => ({
                      id: p,
                      label: PRIORITY_META[p].label,
                      hotkey: PRIORITY_META[p].hotkey,
                      icon: <PriorityIcon priority={p} className="w-3.5 h-3.5 shrink-0" />,
                      isSelected: ptPriority === p,
                    }))}
                    onSelect={(item) => setPtPriority(item.id as IssuePriority)}
                    onClose={closePickerAndRefocus}
                  />
                )}
              </div>
            </div>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-muted">Summary</span>
              <input
                type="text"
                value={ptDesc}
                onChange={(e) => setPtDesc(e.target.value)}
                placeholder="Short project summary..."
                className="w-full h-8 px-2.5 rounded-[6px] bg-[#0B0C0F] border border-white/[0.08] text-[12px] text-zinc-200 placeholder:text-muted focus:outline-none"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-medium text-muted">Overview spec</span>
              <textarea
                value={ptOverview}
                onChange={(e) => setPtOverview(e.target.value)}
                rows={4}
                placeholder="Default overview markdown..."
                className="w-full p-2.5 rounded-[6px] bg-[#0B0C0F] border border-white/[0.08] text-[12px] text-zinc-200 placeholder:text-muted focus:outline-none resize-y"
              />
            </label>

            {/* Default Milestones */}
            <div className="space-y-2 pt-2 border-t border-white/[0.06]">
              <span className="text-[11px] font-medium text-muted block">
                Default milestones ({ptMilestones.length})
              </span>
              <div className="space-y-1">
                {ptMilestones.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 px-2.5 h-7 rounded-[5px] bg-[#0B0C0F] border border-white/[0.06] text-[12px] text-zinc-200"
                  >
                    <span className="truncate">{m.title}</span>
                    <button
                      type="button"
                      aria-label={`Remove milestone ${m.title}`}
                      onClick={() =>
                        setPtMilestones((prev) => prev.filter((x) => x.id !== m.id))
                      }
                      className="text-muted hover:text-red-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newMsTitle}
                  onChange={(e) => setNewMsTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newMsTitle.trim()) {
                      e.preventDefault();
                      setPtMilestones((prev) => [
                        ...prev,
                        { id: `pms_${Date.now().toString(36)}`, title: newMsTitle.trim() },
                      ]);
                      setNewMsTitle('');
                    }
                  }}
                  placeholder="Add milestone title..."
                  className="flex-1 h-7 px-2.5 rounded-[5px] bg-[#0B0C0F] border border-white/[0.08] text-[12px] text-zinc-200 placeholder:text-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newMsTitle.trim()) return;
                    setPtMilestones((prev) => [
                      ...prev,
                      { id: `pms_${Date.now().toString(36)}`, title: newMsTitle.trim() },
                    ]);
                    setNewMsTitle('');
                  }}
                  className="h-7 px-2.5 rounded-[5px] bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] text-zinc-200 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Starter Issues */}
            <div className="space-y-2 pt-2 border-t border-white/[0.06]">
              <span className="text-[11px] font-medium text-muted block">
                Starter issues ({ptStarterIssues.length})
              </span>
              <div className="space-y-1">
                {ptStarterIssues.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-2 px-2.5 h-7 rounded-[5px] bg-[#0B0C0F] border border-white/[0.06] text-[12px] text-zinc-200"
                  >
                    <span className="truncate">{st.title}</span>
                    <button
                      type="button"
                      aria-label={`Remove starter issue ${st.title}`}
                      onClick={() =>
                        setPtStarterIssues((prev) => prev.filter((x) => x.id !== st.id))
                      }
                      className="text-muted hover:text-red-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newStarterTitle}
                  onChange={(e) => setNewStarterTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newStarterTitle.trim()) {
                      e.preventDefault();
                      setPtStarterIssues((prev) => [
                        ...prev,
                        {
                          id: `psi_${Date.now().toString(36)}`,
                          title: newStarterTitle.trim(),
                          status: workspaceStore.defaultIssueStatusId,
                        },
                      ]);
                      setNewStarterTitle('');
                    }
                  }}
                  placeholder="Add starter issue title..."
                  className="flex-1 h-7 px-2.5 rounded-[5px] bg-[#0B0C0F] border border-white/[0.08] text-[12px] text-zinc-200 placeholder:text-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newStarterTitle.trim()) return;
                    setPtStarterIssues((prev) => [
                      ...prev,
                      {
                        id: `psi_${Date.now().toString(36)}`,
                        title: newStarterTitle.trim(),
                        status: workspaceStore.defaultIssueStatusId,
                      },
                    ]);
                    setNewStarterTitle('');
                  }}
                  className="h-7 px-2.5 rounded-[5px] bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] text-zinc-200 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
              {selectedProjectTplId ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    workspaceStore.openCreateProjectWithTemplate(selectedProjectTplId);
                  }}
                  className="h-8 px-3 rounded-[6px] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[12px] text-zinc-200 cursor-pointer"
                >
                  Use template
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={!ptName.trim()}
                onClick={handleSaveProjectTemplate}
                className="h-8 px-3.5 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] disabled:opacity-40 disabled:pointer-events-none text-[12px] font-medium text-white cursor-pointer"
              >
                Save template
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (embedded) return content;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {content}
    </div>
  );
});
