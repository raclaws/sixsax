import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Bookmark,
  BookmarkPlus,
  FileText,
  Flag,
  FolderKanban,
  Inbox,
  Layers,
  ListFilter,
  PanelRight,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { buildActionRegistry, formatTargetLabel } from './actions/registry';
import { BoardView } from './components/BoardView';
import { CommandPalette } from './components/CommandPalette';
import { ContextMenu } from './components/ContextMenu';
import { ContextualPicker } from './components/ContextualPicker';
import { CreateProjectModal } from './components/CreateProjectModal';
import { DeclineTriageModal } from './components/DeclineTriageModal';
import { DisplayOptionsPopover } from './components/DisplayOptionsPopover';
import { FilterBuilderPopover } from './components/FilterBuilderPopover';
import {
  KbdTokens,
  PriorityIcon,
  ProjectStatusIcon,
  StatusIcon,
} from './components/Icons';
import { IssueDetailPane } from './components/IssueDetailPane';
import { IssueViewDetailsDrawer } from './components/IssueViewDetailsDrawer';
import { LabelManagerModal } from './components/LabelManagerModal';
import { ProjectDetailsSidebar } from './components/ProjectDetailsSidebar';
import { ProjectHeader } from './components/ProjectHeader';
import { ProjectOverviewPane } from './components/ProjectOverviewPane';
import { ProjectsOverview } from './components/ProjectsOverview';
import { QuickCreateModal } from './components/QuickCreateModal';
import { SaveViewModal } from './components/SaveViewModal';
import { SearchablePicker, SearchablePickerItem } from './components/SearchablePicker';
import { SettingsModal } from './components/SettingsModal';
import { ShortcutHelpModal } from './components/ShortcutHelpModal';
import { Sidebar } from './components/Sidebar';
import { StatusManagerModal } from './components/StatusManagerModal';
import { ProjectBadge } from './components/ui/ProjectIconPicker';
import { SyncVaultModal } from './components/SyncVaultModal';
import { TemplatesManagerModal } from './components/TemplatesManagerModal';
import { ToastBanner } from './components/ToastBanner';
import { VirtualizedIssueList } from './components/VirtualizedIssueList';
import { PRIORITY_META } from './data/seed';
import { useKeyboardEngine } from './hooks/useKeyboardEngine';
import { workspaceStore } from './store/workspaceStore';
import {
  FilterRule,
  IssuePriority,
  ViewId,
} from './types/issue';

const VIEW_LABELS: Partial<Record<Exclude<ViewId, 'project' | 'custom'>, string>> = {
  triage: 'Triage',
  active: 'Active Issues',
  backlog: 'Backlog',
  projects: 'Projects',
  all: 'All Issues',
};

const TOP_VIEW_TABS: {
  id: 'active' | 'backlog' | 'all';
  label: string;
}[] = [
  { id: 'active', label: 'Active' },
  { id: 'backlog', label: 'Backlog' },
  { id: 'all', label: 'All Issues' },
];

const FIELD_LABELS: Record<FilterRule['field'], string> = {
  domain: 'Domain',
  status: 'Status',
  priority: 'Priority',
  project: 'Project',
  label: 'Label',
  dueDate: 'Due date',
};

const DUE_PRESET_LABELS: Record<string, string> = {
  overdue: 'Overdue',
  today: 'Due today',
  upcoming: 'Upcoming',
  has_date: 'Has due date',
  no_date: 'No due date',
};

function formatRuleValue(rule: FilterRule): string {
  switch (rule.field) {
    case 'status':
      return workspaceStore.getStatusDef(rule.value).name;
    case 'priority':
      return PRIORITY_META[rule.value as IssuePriority]?.label ?? rule.value;
    case 'project':
      if (rule.value === 'none') return 'No project';
      return workspaceStore.projectsById.get(rule.value)?.name ?? rule.value;
    case 'domain':
      return workspaceStore.domainsById.get(rule.value)?.name ?? rule.value;
    case 'label':
      if (rule.value === 'none') return 'No label';
      return workspaceStore.labelsById.get(rule.value)?.name ?? rule.value;
    case 'dueDate':
      return DUE_PRESET_LABELS[rule.value] ?? rule.value;
  }
}

const App = observer(function App() {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [hoveredViewTab, setHoveredViewTab] = useState<{
    label: string;
    hotkey?: string;
    left: number;
    top: number;
  } | null>(null);
  const templatePickerMode = workspaceStore.templatePickerMode;

  useEffect(() => {
    workspaceStore.init();
    const onHashChange = () => {
      workspaceStore.openIssueFromHash();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleExportBackup = useCallback(() => {
    const snapshot = workspaceStore.exportWorkspaceJson();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-solo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    workspaceStore.showToast(
      `Exported ${snapshot.issues.length} issues to JSON`,
      false
    );
  }, []);

  const handleImportFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const parsed: unknown = JSON.parse(text);
        await workspaceStore.importWorkspaceJson(parsed);
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Invalid workspace JSON file';
        workspaceStore.showToast(msg, false);
      }
    },
    []
  );

  const actions = useMemo(
    () =>
      buildActionRegistry({
        setView: (view) => workspaceStore.setView(view),
        setGroupBy: (mode) => workspaceStore.setGroupBy(mode),
        toggleLayoutMode: () => workspaceStore.toggleLayoutMode(),
        openPicker: (mode, projectTargetId = null) =>
          workspaceStore.openPicker(mode, projectTargetId),
        openQuickCreate: () => workspaceStore.setQuickCreateOpen(true),
        openCreateProject: () => workspaceStore.setCreateProjectOpen(true),
        openLabelManager: (scope) => workspaceStore.setLabelManagerOpen(true, scope),
        openStatusManager: () => workspaceStore.setStatusManagerOpen(true),
        openTemplateManager: (tab) => workspaceStore.setTemplateManagerOpen(true, tab),
        openNewIssueFromTemplatePicker: () => workspaceStore.setTemplatePickerMode('issue'),
        openNewProjectFromTemplatePicker: () => workspaceStore.setTemplatePickerMode('project'),
        openFilter: () => workspaceStore.setFilterOpen(true),
        openDisplayOptions: () => workspaceStore.setDisplayOptionsOpen(true),
        openSaveView: () => workspaceStore.setSaveViewOpen(true),
        toggleCommandPalette: () => workspaceStore.toggleCommandPalette(),
        openShortcutHelp: () => workspaceStore.setShortcutHelpOpen(true),
        moveCursor: (delta) => workspaceStore.moveCursor(delta),
        extendSelection: (delta) => workspaceStore.extendSelection(delta),
        toggleSelectActive: () => workspaceStore.toggleSelectActive(),
        selectAllVisible: () => workspaceStore.selectAllVisible(),
        clearSelection: () => workspaceStore.clearSelection(),
        nudgeIssues: (direction, extreme) =>
          workspaceStore.nudgeActiveIssues(direction, extreme),
        openActiveIssue: () => {
          if (workspaceStore.activeIssueId) {
            workspaceStore.openIssueDetail(workspaceStore.activeIssueId);
          }
        },
        openActiveProject: () => {
          if (workspaceStore.activeProjectCursorId) {
            workspaceStore.setView('project', workspaceStore.activeProjectCursorId);
          }
        },
        closeIssueDetail: () => workspaceStore.closeIssueDetail(),
        renameTargetIssue: () => {
          if (workspaceStore.openIssueId) {
            workspaceStore.triggerDetailRename();
          } else if (workspaceStore.activeIssueId) {
            workspaceStore.startInlineRename(workspaceStore.activeIssueId);
          }
        },
        renameTargetProject: () => workspaceStore.triggerProjectRename(),
        setProjectTab: (tab) => workspaceStore.setProjectTab(tab),
        toggleProjectDetailsSidebar: () =>
          workspaceStore.toggleProjectDetailsSidebar(),
        focusDescription: () => workspaceStore.triggerDetailFocusDescription(),
        addSubIssue: (parentId) => {
          if (workspaceStore.openIssueId !== parentId) {
            workspaceStore.openIssueDetail(parentId);
          }
          workspaceStore.triggerDetailAddSubIssue();
        },
        expandOrCollapseSubIssues: (dir) => {
          const id = workspaceStore.activeIssueId;
          if (!id) return;
          const issue = workspaceStore.issuesById.get(id);
          if (!issue) return;
          if (dir === 'expand') {
            if (issue.subIssues.length > 0) {
              workspaceStore.setParentExpanded(id, true);
            }
          } else {
            if (
              issue.subIssues.length > 0 &&
              workspaceStore.expandedParentIds.has(id)
            ) {
              workspaceStore.setParentExpanded(id, false);
            } else if (
              issue.parentId &&
              workspaceStore.issuesById.has(issue.parentId)
            ) {
              workspaceStore.setParentExpanded(issue.parentId, false);
              workspaceStore.focusIssue(issue.parentId);
            }
          }
        },
        copyIssueId: (id) => workspaceStore.copyIssueId(id),
        copyIssueBranch: (id) => workspaceStore.copyIssueBranch(id),
        copyIssueUrl: (id) => workspaceStore.copyIssueUrl(id),
        deleteTargets: (ids) => workspaceStore.deleteIssues(ids),
        clearDueDate: (ids) =>
          workspaceStore.patchIssues(ids, { dueDate: null }, 'Removed due date'),
        acceptTriage: (ids) => {
          const acceptStatus = workspaceStore.defaultIssueStatusId;
          const acceptDef = workspaceStore.getStatusDef(acceptStatus);
          workspaceStore.patchIssues(
            ids,
            { status: acceptStatus },
            `Accepted to ${acceptDef.name}`,
            { clearSelection: true }
          );
        },
        declineTriage: (ids) => {
          workspaceStore.requestDeclineTriage(ids);
        },
        toggleFocus: (ids) => workspaceStore.toggleFocusOnIssues(ids),
        undo: () => {
          workspaceStore.undo();
        },
        focusSearch: () => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        },
        toggleSidebar: () => workspaceStore.toggleSidebar(),
        toggleRowDensity: () => workspaceStore.toggleRowDensity(),
        openSyncModal: () => workspaceStore.setSyncModalOpen(true),
        exportBackup: handleExportBackup,
        triggerImportBackup: () => fileInputRef.current?.click(),
        clearWorkspace: () => {
          void workspaceStore.clearToEmptyWorkspace();
        },
        restoreSeedData: () => {
          void workspaceStore.restoreSeedWorkspace();
        },
      }),
    [handleExportBackup]
  );

  const handleSwitchViewTab = useCallback((index: number) => {
    setHoveredViewTab(null);
    if (index === 0) {
      workspaceStore.setView('active');
      return;
    }
    if (index === 1) {
      workspaceStore.setView('backlog');
      return;
    }
    if (index === 2) {
      workspaceStore.setView('all');
      return;
    }
    const customView = workspaceStore.customViews[index - TOP_VIEW_TABS.length];
    if (customView) {
      workspaceStore.setView('custom', customView.id);
    }
  }, []);

  const actionContext = workspaceStore.actionContext;

  const { pendingChord } = useKeyboardEngine({
    actions,
    context: actionContext,
    onEscapeOverlay: () => workspaceStore.closeTopOverlay(),
    onEscapeDetail: () => workspaceStore.closeIssueDetail(),
    onSwitchViewTab: handleSwitchViewTab,
  });

  const openIssue = workspaceStore.openIssue;
  const openIssuePos = openIssue
    ? workspaceStore.visualOrderedIds.indexOf(openIssue.id)
    : -1;

  const activeProject =
    workspaceStore.activeView === 'project' && workspaceStore.activeProjectId
      ? workspaceStore.projectsById.get(workspaceStore.activeProjectId) ?? null
      : null;

  const activeCustomView = workspaceStore.activeCustomView;
  const isProjectsOverview = workspaceStore.activeView === 'projects';
  const isProjectOverviewTab = Boolean(
    activeProject && workspaceStore.projectTab === 'overview'
  );

  const headerTitle =
    workspaceStore.activeView === 'project'
      ? activeProject?.name ?? 'Project'
      : workspaceStore.activeView === 'custom'
        ? activeCustomView?.name ?? 'Custom View'
        : VIEW_LABELS[workspaceStore.activeView] ?? 'Issues';

  const headerCount = isProjectsOverview
    ? workspaceStore.filteredProjects.length
    : workspaceStore.filteredIssues.length;

  const favoriteTarget: { kind: 'project' | 'customView' | 'view'; id: string } | null =
    activeProject
      ? { kind: 'project', id: activeProject.id }
      : activeCustomView
        ? { kind: 'customView', id: activeCustomView.id }
        : workspaceStore.activeView !== 'projects' &&
            workspaceStore.activeView !== 'project' &&
            workspaceStore.activeView !== 'custom'
          ? { kind: 'view', id: workspaceStore.activeView }
          : null;

  const isCurrentFavorited = favoriteTarget
    ? workspaceStore.isFavorited(favoriteTarget.kind, favoriteTarget.id)
    : false;

  const activeFilters = workspaceStore.activeFilters;
  const hasFilterStrip =
    !isProjectsOverview &&
    !isProjectOverviewTab &&
    (activeFilters.length > 0 ||
      workspaceStore.searchQuery.trim() !== '' ||
      workspaceStore.activeView === 'custom');

  const pickerHasTarget =
    workspaceStore.resolvedTargetIds.length > 0 ||
    workspaceStore.resolvedProjectTargetId !== null;

  const handleRootContextMenu = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target?.closest('input, textarea, [contenteditable="true"], [contenteditable=""], a[href]')
    ) {
      return;
    }
    const selection = window.getSelection?.()?.toString();
    if (selection && selection.trim().length > 0) {
      return;
    }
    e.preventDefault();
  }, []);

  const templatePickerItems: SearchablePickerItem[] =
    templatePickerMode === 'issue'
      ? workspaceStore.issueTemplates.map((tpl) => ({
          id: tpl.id,
          label: tpl.name,
          sublabel:
            tpl.subIssues.length > 0
              ? `${tpl.subIssues.length} sub-issues`
              : tpl.titlePrefix || undefined,
          icon: <FileText className="w-3.5 h-3.5 text-[#8A94F0] shrink-0" />,
        }))
      : templatePickerMode === 'project'
        ? workspaceStore.projectTemplates.map((tpl) => ({
            id: tpl.id,
            label: tpl.name,
            sublabel: `${tpl.milestones.length}m · ${tpl.starterIssues.length}i`,
            icon: (
              <span
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: tpl.color }}
                aria-hidden="true"
              />
            ),
          }))
        : [];

  const renderTemplatePreview = useCallback(
    (item: SearchablePickerItem) => {
      if (templatePickerMode === 'issue') {
        const tpl = workspaceStore.issueTemplates.find((t) => t.id === item.id);
        if (!tpl) return null;
        const stDef = workspaceStore.getStatusDef(tpl.status);
        const tplLabels = tpl.labels
          .map((lid) => workspaceStore.labelsById.get(lid))
          .filter(Boolean);
        return (
          <div className="space-y-3 text-[12px]">
            <div>
              <div className="text-[14px] font-semibold text-zinc-100 leading-snug">
                {tpl.name}
              </div>
              {tpl.titlePrefix && (
                <div className="font-mono text-[11px] text-muted mt-0.5">
                  Prefix: {tpl.titlePrefix}
                </div>
              )}
            </div>
            <div className="border-t border-white/[0.06] pt-2.5 space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Status</span>
                <span className="inline-flex items-center gap-1.5 text-zinc-200">
                  <StatusIcon
                    status={tpl.status}
                    category={stDef.category}
                    color={stDef.color}
                    className="w-3.5 h-3.5"
                  />
                  <span>{stDef.name}</span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Priority</span>
                <span className="inline-flex items-center gap-1.5 text-zinc-200">
                  <PriorityIcon priority={tpl.priority} className="w-3 h-3" />
                  <span>{PRIORITY_META[tpl.priority].label}</span>
                </span>
              </div>
              {tpl.estimate !== null && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Estimate</span>
                  <span className="font-mono tabular-nums text-zinc-200">
                    {tpl.estimate} pts
                  </span>
                </div>
              )}
              {tplLabels.length > 0 && (
                <div className="flex items-start justify-between gap-2">
                  <span className="text-muted pt-0.5">Labels</span>
                  <div className="flex flex-wrap justify-end gap-1">
                    {tplLabels.slice(0, 4).map((l) =>
                      l ? (
                        <span
                          key={l.id}
                          className="inline-flex items-center gap-1 px-1.5 h-5 rounded-[4px] bg-white/[0.05] text-[10px] text-zinc-300"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-[2px]"
                            style={{ backgroundColor: l.color }}
                          />
                          <span>{l.name}</span>
                        </span>
                      ) : null
                    )}
                  </div>
                </div>
              )}
            </div>
            {tpl.subIssues.length > 0 && (
              <div className="border-t border-white/[0.06] pt-2.5 space-y-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-muted">
                  Sub-issues ({tpl.subIssues.length})
                </div>
                <ul className="space-y-1 text-[11px] text-zinc-300">
                  {tpl.subIssues.slice(0, 4).map((sub, i) => (
                    <li key={`${tpl.id}-sub-${i}`} className="truncate">
                      · {sub.title}
                    </li>
                  ))}
                  {tpl.subIssues.length > 4 && (
                    <li className="text-muted">+{tpl.subIssues.length - 4} more</li>
                  )}
                </ul>
              </div>
            )}
            {tpl.description && (
              <p className="text-[11px] text-zinc-400 leading-relaxed border-t border-white/[0.06] pt-2.5 line-clamp-3">
                {tpl.description}
              </p>
            )}
          </div>
        );
      }

      const tpl = workspaceStore.projectTemplates.find((t) => t.id === item.id);
      if (!tpl) return null;
      const stDef = workspaceStore.getProjectStatusDef(tpl.status);
      return (
        <div className="space-y-3 text-[12px]">
          <div className="flex items-start gap-2.5">
            <span
              className="w-3 h-3 rounded-[3px] mt-1 shrink-0"
              style={{ backgroundColor: tpl.color }}
            />
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-zinc-100 leading-snug">
                {tpl.name}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 mt-1 text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <ProjectStatusIcon
                    status={tpl.status}
                    category={stDef.category}
                    color={stDef.color}
                    className="w-3.5 h-3.5"
                  />
                  <span>{stDef.name}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <PriorityIcon priority={tpl.priority} className="w-3 h-3" />
                  <span>{PRIORITY_META[tpl.priority].label}</span>
                </span>
              </div>
            </div>
          </div>
          {tpl.milestones.length > 0 && (
            <div className="border-t border-white/[0.06] pt-2.5 space-y-1">
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted">
                Milestones ({tpl.milestones.length})
              </div>
              <ul className="space-y-1 text-[11px] text-zinc-300">
                {tpl.milestones.slice(0, 4).map((m, i) => (
                  <li key={`${tpl.id}-ms-${i}`} className="flex items-center gap-1.5 truncate">
                    <Flag className="w-3 h-3 text-[#7C86E8] shrink-0" />
                    <span className="truncate">{m.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {tpl.starterIssues.length > 0 && (
            <div className="border-t border-white/[0.06] pt-2.5 space-y-1">
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted">
                Starter issues ({tpl.starterIssues.length})
              </div>
              <ul className="space-y-1 text-[11px] text-zinc-300">
                {tpl.starterIssues.slice(0, 4).map((si, i) => (
                  <li key={`${tpl.id}-si-${i}`} className="truncate">
                    · {si.title}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {tpl.description && (
            <p className="text-[11px] text-zinc-400 leading-relaxed border-t border-white/[0.06] pt-2.5 line-clamp-3">
              {tpl.description}
            </p>
          )}
        </div>
      );
    },
    [templatePickerMode]
  );

  return (
    <div
      onContextMenu={handleRootContextMenu}
      className="h-screen w-screen flex overflow-hidden bg-[#0E0E10] text-[#E6E8EC]"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportFile}
        className="hidden"
        aria-hidden="true"
      />

      <Sidebar
        actions={actions}
        onExportBackup={handleExportBackup}
        onTriggerImport={() => fileInputRef.current?.click()}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#131316] md:my-1.5 md:mr-1.5 md:h-[calc(100%-12px)] md:rounded-[10px] md:border md:border-white/[0.06]">
        {openIssue ? (
          <IssueDetailPane
            issue={openIssue}
            positionIndex={openIssuePos}
            totalInView={workspaceStore.visualOrderedIds.length}
          />
        ) : (
          <>
            {/* Row 1: Top Chrome Breadcrumb + Favorite Star + Context-Aware Quiet + New CTA */}
            <header className="h-11 px-5 border-b border-white/[0.04] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    workspaceStore.setView(activeProject ? 'projects' : 'active')
                  }
                  className="text-[12px] text-muted hover:text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {activeProject ? 'Projects' : activeCustomView ? 'Views' : 'Solo'}
                </button>
                <span className="text-muted text-[12px] opacity-60" aria-hidden="true">
                  /
                </span>
                {activeProject ? (
                  <ProjectBadge
                    color={activeProject.color}
                    icon={activeProject.icon}
                    fallbackKey={activeProject.id}
                    size="xs"
                  />
                ) : activeCustomView ? (
                  <span
                    className="w-2 h-2 rounded-[2px] shrink-0"
                    style={{ backgroundColor: activeCustomView.color }}
                    aria-hidden="true"
                  />
                ) : workspaceStore.activeView === 'triage' ? (
                  <Inbox className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
                ) : isProjectsOverview ? (
                  <FolderKanban className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
                ) : (
                  <Layers className="w-3.5 h-3.5 text-muted shrink-0" aria-hidden="true" />
                )}
                <h1 className="text-[13px] font-medium text-zinc-100 whitespace-nowrap shrink-0 truncate">
                  {headerTitle}
                </h1>
                <span className="ml-0.5 text-[12px] font-mono text-muted tabular-nums shrink-0">
                  {headerCount}
                </span>

                {favoriteTarget && (
                  <button
                    type="button"
                    onClick={() =>
                      workspaceStore.toggleFavorite(
                        favoriteTarget.kind,
                        favoriteTarget.id
                      )
                    }
                    aria-pressed={isCurrentFavorited}
                    aria-label={
                      isCurrentFavorited
                        ? 'Remove from favorites'
                        : 'Add to favorites'
                    }
                    title={
                      isCurrentFavorited
                        ? 'Remove from favorites'
                        : 'Add to favorites'
                    }
                    className={`p-1 rounded-[5px] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0 ${
                      isCurrentFavorited
                        ? 'text-amber-400'
                        : 'text-muted hover:text-zinc-200'
                    }`}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        isCurrentFavorited ? 'fill-current' : ''
                      }`}
                    />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isProjectsOverview ? (
                  <button
                    type="button"
                    onClick={() => workspaceStore.setCreateProjectOpen(true)}
                    className="h-7 px-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[12px] font-medium text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 text-zinc-400" />
                    <span>New project</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => workspaceStore.setQuickCreateOpen(true)}
                    className="h-7 px-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[12px] font-medium text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 text-zinc-400" />
                    <span>New issue</span>
                    <kbd className="ml-0.5 px-1 h-4 inline-flex items-center rounded-[3px] bg-white/[0.05] font-mono text-[10px] text-muted">
                      C
                    </kbd>
                  </button>
                )}
              </div>
            </header>

            {/* Row 2: Tabs + Toolbar Strip (ProjectsOverview renders its own Row 2 bar below) */}
            {!isProjectsOverview && (
              <div className="h-10 px-5 border-b border-white/[0.05] flex items-center justify-between gap-3 shrink-0">
                {/* Left: Project tabs OR 1-click View + Saved Custom View tabs */}
                <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
                  {activeProject ? (
                    <div
                      role="tablist"
                      aria-label="Project sections"
                      className="flex items-center p-0.5 rounded-[6px] bg-white/[0.04] shrink-0"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={workspaceStore.projectTab === 'overview'}
                        onClick={() => workspaceStore.setProjectTab('overview')}
                        className={`h-6 px-2.5 rounded-[4px] text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          workspaceStore.projectTab === 'overview'
                            ? 'bg-white/[0.09] text-zinc-100'
                            : 'text-muted hover:text-zinc-200'
                        }`}
                      >
                        Overview
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={workspaceStore.projectTab === 'issues'}
                        onClick={() => workspaceStore.setProjectTab('issues')}
                        className={`h-6 px-2.5 rounded-[4px] text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          workspaceStore.projectTab === 'issues'
                            ? 'bg-white/[0.09] text-zinc-100'
                            : 'text-muted hover:text-zinc-200'
                        }`}
                      >
                        Issues
                      </button>
                    </div>
                  ) : (
                    <div
                      role="tablist"
                      aria-label="Issue views"
                      onScroll={() => setHoveredViewTab(null)}
                      className="flex items-center gap-1 min-w-0"
                    >
                      {TOP_VIEW_TABS.map((tab, idx) => {
                        const isActive = workspaceStore.activeView === tab.id;
                        const hotkey = String(idx + 1);
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            aria-label={tab.label}
                            title={`View ${tab.label} (Alt+${hotkey})`}
                            onClick={() => workspaceStore.setView(tab.id)}
                            onMouseEnter={(e) => {
                              const r = e.currentTarget.getBoundingClientRect();
                              setHoveredViewTab({
                                label: tab.label,
                                hotkey,
                                left: r.left,
                                top: r.bottom + 6,
                              });
                            }}
                            onMouseLeave={() => setHoveredViewTab(null)}
                            onBlur={() => setHoveredViewTab(null)}
                            className={`h-7 px-3 rounded-full border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              isActive
                                ? 'bg-white/[0.1] border-white/[0.14] text-zinc-100'
                                : 'bg-white/[0.025] border-white/[0.07] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}

                      {workspaceStore.customViews.map((cv, idx) => {
                        const isActive =
                          workspaceStore.activeView === 'custom' &&
                          workspaceStore.activeCustomViewId === cv.id;
                        const tabNum = TOP_VIEW_TABS.length + idx + 1;
                        const hotkey = tabNum <= 9 ? String(tabNum) : undefined;
                        return (
                          <button
                            key={cv.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            aria-label={cv.name}
                            title={
                              hotkey
                                ? `View ${cv.name} (Alt+${hotkey})`
                                : `View ${cv.name}`
                            }
                            onClick={() => workspaceStore.setView('custom', cv.id)}
                            onMouseEnter={(e) => {
                              const r = e.currentTarget.getBoundingClientRect();
                              setHoveredViewTab({
                                label: cv.name,
                                hotkey,
                                left: r.left,
                                top: r.bottom + 6,
                              });
                            }}
                            onMouseLeave={() => setHoveredViewTab(null)}
                            onBlur={() => setHoveredViewTab(null)}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setHoveredViewTab(null);
                              workspaceStore.openContextMenu({
                                kind: 'view',
                                x: e.clientX,
                                y: e.clientY,
                                viewId: cv.id,
                              });
                            }}
                            className={`h-7 px-3 rounded-full border inline-flex items-center gap-1.5 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              isActive
                                ? 'bg-white/[0.1] border-white/[0.16] text-zinc-100'
                                : 'bg-white/[0.025] border-white/[0.07] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]'
                            }`}
                          >
                            <Bookmark
                              className="w-3 h-3 shrink-0"
                              style={{ color: cv.color }}
                            />
                            <span className="truncate max-w-[160px]">{cv.name}</span>
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => workspaceStore.setSaveViewOpen(true)}
                        title="Save current view"
                        aria-label="Save current view"
                        className="w-7 h-7 rounded-full text-muted hover:text-zinc-100 hover:bg-white/[0.06] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ml-0.5"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Right: Compact Search + Icon-only Filter, Display (incl. List/Board), Details */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {!isProjectOverviewTab && (
                    <>
                      {/* Search Input (/) */}
                      <div className="relative flex items-center w-[156px] h-7 rounded-[6px] bg-white/[0.025] border border-white/[0.06] focus-within:border-[#5E6AD2]/70 px-2">
                        <Search className="w-3.5 h-3.5 text-muted shrink-0 mr-1.5" />
                        <input
                          ref={searchInputRef}
                          type="text"
                          value={workspaceStore.searchQuery}
                          onChange={(e) =>
                            workspaceStore.setSearchQuery(e.target.value)
                          }
                          placeholder="Search..."
                          aria-label="Search issues"
                          className="w-full bg-transparent text-[12px] text-zinc-100 placeholder:text-muted focus:outline-none"
                        />
                        {workspaceStore.searchQuery ? (
                          <button
                            type="button"
                            onClick={() => workspaceStore.setSearchQuery('')}
                            aria-label="Clear search"
                            className="text-muted hover:text-zinc-200 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        ) : (
                          <KbdTokens tokens={['/']} />
                        )}
                      </div>

                      {/* Filter Builder Trigger (F) */}
                      <button
                        type="button"
                        aria-label="Filter"
                        onClick={() => workspaceStore.setFilterOpen(true)}
                        title="Filter (F)"
                        className={`h-7 min-w-7 px-2 rounded-[6px] border inline-flex items-center justify-center gap-1 text-[12px] transition-colors cursor-pointer whitespace-nowrap ${
                          activeFilters.length > 0
                            ? 'bg-[#5E6AD2]/[0.16] border-[#5E6AD2]/45 text-[#C7CDFC]'
                            : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
                        }`}
                      >
                        <ListFilter className="w-3.5 h-3.5" />
                        {activeFilters.length > 0 && (
                          <span className="font-mono text-[11px] tabular-nums">
                            {activeFilters.length}
                          </span>
                        )}
                      </button>

                      {/* Display Options Trigger (⇧V — includes List/Board toggle) */}
                      <button
                        type="button"
                        aria-label="Display"
                        onClick={() => workspaceStore.setDisplayOptionsOpen(true)}
                        title="Display options & layout (⇧V · ⌘B)"
                        className="w-7 h-7 rounded-[6px] border border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    aria-label="Details"
                    aria-pressed={
                      activeProject
                        ? workspaceStore.isProjectDetailsVisible
                        : workspaceStore.issueDetailsOpen
                    }
                    onClick={() => workspaceStore.toggleProjectDetailsSidebar()}
                    title={
                      activeProject
                        ? 'Toggle project details sidebar (⌘I)'
                        : 'Toggle details sidebar (⌘I)'
                    }
                    className={`w-7 h-7 rounded-[6px] border inline-flex items-center justify-center transition-colors cursor-pointer ${
                      (
                        activeProject
                          ? workspaceStore.isProjectDetailsVisible
                          : workspaceStore.issueDetailsOpen
                      )
                        ? 'bg-[#5E6AD2]/[0.16] border-[#5E6AD2]/45 text-[#C7CDFC]'
                        : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
                    }`}
                  >
                    <PanelRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Tokenized Active Filter Strip */}
            {hasFilterStrip && (
              <div className="min-h-9 px-5 py-1.5 border-b border-white/[0.06] bg-[#0E1015] flex flex-wrap items-center justify-between gap-2 shrink-0 text-[12px]">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {activeFilters.map((rule) => (
                    <div
                      key={rule.id}
                      className="inline-flex items-center h-6 rounded-[5px] bg-[#151822] border border-white/[0.1] overflow-hidden text-[11px]"
                    >
                      <span className="px-2 text-zinc-400">
                        {FIELD_LABELS[rule.field]}
                      </span>
                      <button
                        type="button"
                        title="Click to toggle is / is not"
                        onClick={() => workspaceStore.toggleFilterOperator(rule.id)}
                        className="h-full px-1.5 bg-white/[0.03] hover:bg-white/[0.08] border-x border-white/[0.07] text-[#8A94F0] font-medium cursor-pointer"
                      >
                        {rule.operator === 'is' ? 'is' : 'is not'}
                      </button>
                      <span className="px-2 text-zinc-100 font-medium">
                        {formatRuleValue(rule)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${FIELD_LABELS[rule.field]} filter`}
                        onClick={() => workspaceStore.removeFilterRule(rule.id)}
                        className="h-full px-1.5 text-muted hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => workspaceStore.setFilterOpen(true)}
                    className="h-6 px-2 rounded-[5px] border border-dashed border-white/[0.12] hover:border-white/[0.25] text-[11px] text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Filter</span>
                  </button>

                  {(activeFilters.length > 0 || workspaceStore.searchQuery) && (
                    <button
                      type="button"
                      onClick={() => workspaceStore.clearFilters()}
                      className="h-6 px-2 rounded-[5px] text-[11px] text-muted hover:text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {workspaceStore.activeView !== 'custom' ? (
                    <button
                      type="button"
                      onClick={() => workspaceStore.setSaveViewOpen(true)}
                      className="h-6 px-2.5 rounded-[5px] bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <BookmarkPlus className="w-3 h-3 text-[#8A94F0]" />
                      <span>Save view</span>
                    </button>
                  ) : activeCustomView ? (
                    <button
                      type="button"
                      onClick={() =>
                        workspaceStore.deleteCustomView(activeCustomView.id)
                      }
                      className="h-6 px-2.5 rounded-[5px] hover:bg-red-500/15 text-[11px] text-zinc-400 hover:text-red-300 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete view</span>
                    </button>
                  ) : null}
                </div>
              </div>
            )}

            {/* Project Details Header when viewing a project's Issues tab */}
            {activeProject && !isProjectOverviewTab && (
              <ProjectHeader project={activeProject} />
            )}

            {/* Bulk Selection Strip */}
            {!isProjectsOverview &&
              !isProjectOverviewTab &&
              workspaceStore.selectedIds.size > 0 && (
              <div className="h-10 px-5 border-b border-white/[0.07] bg-[#131620] flex items-center justify-between shrink-0 text-[12px]">
                <div className="flex items-center gap-2.5 overflow-x-auto">
                  <span className="font-medium text-zinc-100 tabular-nums shrink-0">
                    {workspaceStore.selectedIds.size} selected
                  </span>
                  <div className="h-3.5 w-px bg-white/[0.1]" />
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('status')}
                    className="h-6 px-2 rounded-[5px] hover:bg-white/[0.07] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <span>Status</span>
                    <KbdTokens tokens={['S']} />
                  </button>
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('priority')}
                    className="h-6 px-2 rounded-[5px] hover:bg-white/[0.07] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <span>Priority</span>
                    <KbdTokens tokens={['P']} />
                  </button>
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('project')}
                    className="h-6 px-2 rounded-[5px] hover:bg-white/[0.07] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <span>Project</span>
                    <KbdTokens tokens={['⇧', 'P']} />
                  </button>
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('dueDate')}
                    className="h-6 px-2 rounded-[5px] hover:bg-white/[0.07] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <span>Due date</span>
                    <KbdTokens tokens={['⇧', 'D']} />
                  </button>
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('estimate')}
                    className="h-6 px-2 rounded-[5px] hover:bg-white/[0.07] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <span>Estimate</span>
                    <KbdTokens tokens={['⇧', 'E']} />
                  </button>
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('labels')}
                    className="h-6 px-2 rounded-[5px] hover:bg-white/[0.07] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <span>Labels</span>
                    <KbdTokens tokens={['L']} />
                  </button>
                  <button
                    type="button"
                    onClick={() => workspaceStore.openPicker('parent')}
                    className="h-6 px-2 rounded-[5px] hover:bg-white/[0.07] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <span>Parent</span>
                    <KbdTokens tokens={['⌘', '⇧', 'U']} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      workspaceStore.deleteIssues(
                        Array.from(workspaceStore.selectedIds)
                      )
                    }
                    className="h-6 px-2 rounded-[5px] hover:bg-red-500/15 text-zinc-400 hover:text-red-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <span>Delete</span>
                    <KbdTokens tokens={['⌘', '⌫']} />
                  </button>

                  {workspaceStore.activeView === 'triage' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const acceptStatus = workspaceStore.defaultIssueStatusId;
                          const acceptDef = workspaceStore.getStatusDef(acceptStatus);
                          workspaceStore.patchIssues(
                            Array.from(workspaceStore.selectedIds),
                            { status: acceptStatus },
                            `Accepted to ${acceptDef.name}`,
                            { clearSelection: true }
                          );
                        }}
                        className="h-6 px-2 rounded-[5px] bg-[#5E6AD2]/25 hover:bg-[#5E6AD2]/35 text-[#B4BCF9] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <span>Accept</span>
                        <KbdTokens tokens={['1']} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          workspaceStore.requestDeclineTriage(
                            Array.from(workspaceStore.selectedIds)
                          );
                        }}
                        className="h-6 px-2 rounded-[5px] hover:bg-white/[0.07] text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <span>Decline</span>
                        <KbdTokens tokens={['D']} />
                      </button>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => workspaceStore.clearSelection()}
                  className="text-zinc-400 hover:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <span>Clear</span>
                  <KbdTokens tokens={['Esc']} />
                </button>
              </div>
            )}

            {/* Main Canvas: Projects Overview, Project Overview, List, or Board */}
            {isProjectsOverview ? (
              <ProjectsOverview searchInputRef={searchInputRef} />
            ) : activeProject && isProjectOverviewTab ? (
              <ProjectOverviewPane project={activeProject} />
            ) : (
              <div className="flex-1 flex min-h-0 overflow-hidden">
                <div className="flex-1 flex flex-col min-w-0 min-h-0">
                  {workspaceStore.layoutMode === 'list' ? (
                    <VirtualizedIssueList />
                  ) : (
                    <BoardView />
                  )}
                </div>
                {activeProject && workspaceStore.projectIssuesDetailsOpen && (
                  <ProjectDetailsSidebar
                    project={activeProject}
                    onJumpToUpdateComposer={() =>
                      workspaceStore.setProjectTab('overview')
                    }
                  />
                )}
                {!activeProject && workspaceStore.issueDetailsOpen && (
                  <IssueViewDetailsDrawer />
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Active Chord Indicator */}
      {pendingChord === 'g' && (
        <div
          className={`fixed bottom-4 ${
            workspaceStore.sidebarCollapsed ? 'left-[68px]' : 'left-[256px]'
          } z-40 h-8 px-3 rounded-[7px] bg-[#181B24] border border-white/[0.12] cadence-overlay cadence-overlay-in flex items-center gap-3 text-[12px] text-zinc-300`}
        >
          <span className="font-mono text-[#8A94F0]">G →</span>
          <span className="text-zinc-400">
            I Triage · E Issues · B Backlog · P Projects
          </span>
        </div>
      )}

      {/* Non-clipping Linear-style Issues View Tab Hover Tooltip */}
      {hoveredViewTab && (
        <div
          role="tooltip"
          style={{ left: Math.max(8, hoveredViewTab.left), top: hoveredViewTab.top }}
          className="fixed z-50 pointer-events-none h-7 px-2.5 rounded-[7px] bg-[#1C1D22] border border-white/[0.11] cadence-overlay inline-flex items-center gap-2 text-[12px] text-zinc-100 whitespace-nowrap"
        >
          <span>View {hoveredViewTab.label}</span>
          {hoveredViewTab.hotkey && (
            <KbdTokens tokens={['Alt', hoveredViewTab.hotkey]} />
          )}
        </div>
      )}

      {pendingChord === 'p' && (
        <div
          className={`fixed bottom-4 ${
            workspaceStore.sidebarCollapsed ? 'left-[68px]' : 'left-[256px]'
          } z-40 h-8 px-3 rounded-[7px] bg-[#181B24] border border-white/[0.12] cadence-overlay cadence-overlay-in flex items-center gap-3 text-[12px] text-zinc-300`}
        >
          <span className="font-mono text-[#8A94F0]">P →</span>
          <span className="text-zinc-400">P Set Project Priority</span>
        </div>
      )}

      {/* Overlays */}
      {workspaceStore.pickerMode && pickerHasTarget && (
        <ContextualPicker
          mode={workspaceStore.pickerMode}
          targetLabel={formatTargetLabel(actionContext)}
          targetIds={workspaceStore.resolvedTargetIds}
          projectTargetId={workspaceStore.resolvedProjectTargetId}
          anchor={workspaceStore.pickerAnchor}
          onClose={() => workspaceStore.closePicker()}
        />
      )}

      {workspaceStore.isFilterOpen && (
        <FilterBuilderPopover
          onClose={() => workspaceStore.setFilterOpen(false)}
        />
      )}

      {workspaceStore.isDisplayOptionsOpen && (
        <DisplayOptionsPopover
          onClose={() => workspaceStore.setDisplayOptionsOpen(false)}
        />
      )}

      {workspaceStore.isSaveViewOpen && (
        <SaveViewModal
          onClose={() => workspaceStore.setSaveViewOpen(false)}
        />
      )}

      {workspaceStore.isCommandPaletteOpen && (
        <CommandPalette
          actions={actions}
          context={actionContext}
          onClose={() => workspaceStore.setCommandPaletteOpen(false)}
        />
      )}

      {workspaceStore.isQuickCreateOpen && (
        <QuickCreateModal
          onClose={() => workspaceStore.setQuickCreateOpen(false)}
        />
      )}

      {workspaceStore.isCreateProjectOpen && (
        <CreateProjectModal
          onClose={() => workspaceStore.setCreateProjectOpen(false)}
        />
      )}

      {workspaceStore.isLabelManagerOpen && (
        <LabelManagerModal
          onClose={() => workspaceStore.setLabelManagerOpen(false)}
        />
      )}

      {workspaceStore.isStatusManagerOpen && (
        <StatusManagerModal
          onClose={() => workspaceStore.setStatusManagerOpen(false)}
        />
      )}

      {workspaceStore.isTemplateManagerOpen && (
        <TemplatesManagerModal
          onClose={() => workspaceStore.setTemplateManagerOpen(false)}
        />
      )}

      {workspaceStore.isSettingsOpen && (
        <SettingsModal
          onClose={() => workspaceStore.closeSettings()}
          onExportBackup={handleExportBackup}
          onTriggerImport={() => fileInputRef.current?.click()}
        />
      )}

      {templatePickerMode && (
        <SearchablePicker
          variant="dialog"
          headerChip={
            templatePickerMode === 'issue' ? 'Issue template' : 'Project template'
          }
          actionLabel="Use template"
          ariaLabel={
            templatePickerMode === 'issue'
              ? 'New issue from template'
              : 'New project from template'
          }
          placeholder={
            templatePickerMode === 'issue'
              ? 'Choose an issue template...'
              : 'Choose a project template...'
          }
          emptyMessage="No templates saved yet"
          items={templatePickerItems}
          renderPreview={renderTemplatePreview}
          secondaryAction={{
            label: 'Manage templates',
            onAction: () => {
              const tab = templatePickerMode;
              workspaceStore.setTemplatePickerMode(null);
              workspaceStore.setTemplateManagerOpen(true, tab);
            },
          }}
          onSelect={(item) => {
            if (templatePickerMode === 'issue') {
              workspaceStore.openQuickCreateWithTemplate(item.id);
            } else {
              workspaceStore.openCreateProjectWithTemplate(item.id);
            }
          }}
          onClose={() => workspaceStore.setTemplatePickerMode(null)}
        />
      )}

      {workspaceStore.isShortcutHelpOpen && (
        <ShortcutHelpModal
          actions={actions}
          onClose={() => workspaceStore.setShortcutHelpOpen(false)}
        />
      )}

      {workspaceStore.isSyncModalOpen && (
        <SyncVaultModal onClose={() => workspaceStore.setSyncModalOpen(false)} />
      )}

      {workspaceStore.pendingDeclineIds.length > 0 && <DeclineTriageModal />}

      {workspaceStore.pendingMoveProjectDomain && (() => {
        const pending = workspaceStore.pendingMoveProjectDomain;
        const proj = workspaceStore.projectsById.get(pending.projectId);
        const targetDom = workspaceStore.domainsById.get(pending.targetDomainId);
        if (!proj || !targetDom) return null;
        const issueCount = Array.from(workspaceStore.issuesById.values()).filter(
          (i) => i.projectId === proj.id
        ).length;
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                workspaceStore.clearPendingMoveProjectDomain();
              }
            }}
          >
            <div
              role="dialog"
              aria-label={`Move ${proj.name} to ${targetDom.name}`}
              className="w-full max-w-[420px] rounded-[10px] bg-[#1C1C21] border border-white/[0.12] cadence-overlay cadence-overlay-in overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-white/[0.06] text-[13px] font-semibold text-zinc-100">
                Move project to {targetDom.name}?
              </div>
              <div className="p-4 text-[12px] text-zinc-300 leading-relaxed space-y-2">
                <p>
                  <span className="font-medium text-zinc-100">{proj.name}</span> has{' '}
                  <span className="font-mono tabular-nums text-zinc-100">
                    {issueCount} {issueCount === 1 ? 'issue' : 'issues'}
                  </span>
                  . Should those issues move to{' '}
                  <span className="font-medium text-zinc-100">{targetDom.name}</span> ({targetDom.key}) as well?
                </p>
                <p className="text-[11px] text-muted">
                  Moving issues re-prefixes their identifiers and maps statuses by category.
                </p>
              </div>
              <div className="px-4 py-3 border-t border-white/[0.06] bg-[#16161A] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => workspaceStore.clearPendingMoveProjectDomain()}
                  className="h-7 px-3 rounded-[5px] text-[12px] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    workspaceStore.moveProjectToDomain(proj.id, targetDom.id, false)
                  }
                  className="h-7 px-3 rounded-[5px] bg-white/[0.08] hover:bg-white/[0.14] text-[12px] text-zinc-100 cursor-pointer"
                >
                  Project only
                </button>
                <button
                  type="button"
                  onClick={() =>
                    workspaceStore.moveProjectToDomain(proj.id, targetDom.id, true)
                  }
                  className="h-7 px-3 rounded-[5px] bg-[#5E6AD2] hover:bg-[#6A76DE] text-[12px] font-medium text-white cursor-pointer"
                >
                  Move project &amp; issues
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {workspaceStore.contextMenu && <ContextMenu />}

      <ToastBanner
        toast={workspaceStore.toast}
        onUndo={() => workspaceStore.undo()}
        onDismiss={() => workspaceStore.dismissToast()}
      />
    </div>
  );
});

export default App;
