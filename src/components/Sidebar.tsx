import { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderKanban,
  Inbox,
  Keyboard,
  Layers,
  LogOut,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  SquarePen,
  Star,
} from 'lucide-react';
import { getShortcutTokens } from '../actions/registry';
import { workspaceStore } from '../store/workspaceStore';
import { ActionDef, ViewId } from '../types/issue';
import { useOptionalAuth } from './AuthContext';
import { KbdTokens } from './Icons';
import { ProjectBadge } from './ui/ProjectIconPicker';

interface SidebarProps {
  actions: ActionDef[];
  onExportBackup?: () => void;
  onTriggerImport?: () => void;
}

const PRIMARY_NAV_ITEMS: {
  id: 'triage' | 'active';
  label: string;
  actionId: string;
  icon: typeof Inbox;
  actionableCount?: boolean;
}[] = [
  { id: 'triage', label: 'Triage', actionId: 'nav:triage', icon: Inbox, actionableCount: true },
  { id: 'active', label: 'Issues', actionId: 'nav:active', icon: Layers },
];

const FAVORITE_VIEW_META: Partial<
  Record<
    Exclude<ViewId, 'project' | 'projects' | 'custom'>,
    { label: string; icon: typeof Inbox }
  >
> = {
  triage: { label: 'Triage', icon: Inbox },
  active: { label: 'Issues', icon: Layers },
  backlog: { label: 'Backlog', icon: Layers },
  all: { label: 'All Issues', icon: Layers },
};

export const Sidebar = observer(function Sidebar({ actions }: SidebarProps) {
  const counts = workspaceStore.counts;
  const isProjectsActive =
    workspaceStore.activeView === 'projects' || workspaceStore.activeView === 'project';
  const isIssuesSectionActive =
    workspaceStore.activeView === 'active' ||
    workspaceStore.activeView === 'backlog' ||
    workspaceStore.activeView === 'all';
  const renamingViewId = workspaceStore.viewRenameTargetId;
  const collapsed = workspaceStore.sidebarCollapsed;
  const [viewRenameDraft, setViewRenameDraft] = useState('');
  const [favoritesOpen, setFavoritesOpen] = useState(true);
  const [collapsedDomains, setCollapsedDomains] = useState<Record<string, boolean>>({});
  const [avatarFailed, setAvatarFailed] = useState(false);
  const viewRenameCancelRef = useRef(false);
  const authCtx = useOptionalAuth();
  const signedInUser = authCtx?.user ?? null;
  const domains = workspaceStore.orderedDomains;
  const multiDomain = domains.length > 1;

  useEffect(() => {
    setAvatarFailed(false);
  }, [signedInUser?.photoURL]);

  useEffect(() => {
    if (!renamingViewId) return;
    const found = workspaceStore.customViews.find((v) => v.id === renamingViewId);
    if (found) {
      viewRenameCancelRef.current = false;
      setViewRenameDraft(found.name);
    }
  }, [renamingViewId]);

  const hasConnectedSync = Boolean(workspaceStore.connectedFolderName);
  const userInitial = (
    signedInUser?.displayName?.trim()[0] ||
    signedInUser?.email?.trim()[0] ||
    'U'
  ).toUpperCase();

  if (collapsed) {
    return (
      <aside className="w-[52px] shrink-0 h-full bg-[#0E0E10] flex flex-col items-center select-none transition-[width] duration-150">
        {/* Collapsed Header */}
        <div className="h-12 w-full flex items-center justify-center">
          <button
            type="button"
            onClick={() => workspaceStore.toggleSidebar()}
            title="Expand sidebar (⌘\)"
            aria-label="Expand sidebar"
            className="w-7 h-7 rounded-[6px] bg-[#5E6AD2] hover:bg-[#6A76DE] flex items-center justify-center text-white cursor-pointer"
          >
            <PanelLeftOpen className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Search & Compose Icons */}
        <div className="pt-1 pb-2 flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => workspaceStore.setCommandPaletteOpen(true)}
            title="Search & commands (⌘K)"
            aria-label="Search and commands"
            className="w-8 h-8 rounded-[6px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              workspaceStore.activeView === 'projects'
                ? workspaceStore.setCreateProjectOpen(true)
                : workspaceStore.setQuickCreateOpen(true)
            }
            title={workspaceStore.activeView === 'projects' ? 'New project' : 'New issue (C)'}
            aria-label={workspaceStore.activeView === 'projects' ? 'New project' : 'New issue'}
            className="w-8 h-8 rounded-[6px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
          >
            <SquarePen className="w-4 h-4" />
          </button>
        </div>

        {/* Collapsed Primary Nav */}
        <nav
          className="flex-1 w-full px-2 py-1 flex flex-col items-center gap-1 overflow-y-auto"
          aria-label="Workspace navigation"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.id === 'active'
                ? isIssuesSectionActive
                : workspaceStore.activeView === item.id;
            const badgeCount = item.actionableCount ? counts[item.id] : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => workspaceStore.setView(item.id)}
                title={badgeCount > 0 ? `${item.label} (${badgeCount})` : item.label}
                aria-label={item.label}
                className={`relative w-8 h-8 rounded-[6px] flex items-center justify-center transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-white/[0.09] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {badgeCount > 0 && !isActive && (
                  <span
                    className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#7C86E8]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}

          <div className="w-5 h-px bg-white/[0.07] my-1" />

          <button
            type="button"
            onClick={() => workspaceStore.setView('projects')}
            title="Projects (G P)"
            aria-label="Projects"
            className={`w-8 h-8 rounded-[6px] flex items-center justify-center transition-colors cursor-pointer ${
              isProjectsActive
                ? 'bg-white/[0.09] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]'
            }`}
          >
            <FolderKanban className="w-4 h-4" />
          </button>
        </nav>

        {/* Collapsed Footer (2 icons) */}
        <div className="w-full py-2.5 flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => workspaceStore.openSettings('statuses')}
            title={
              hasConnectedSync
                ? `Settings · Synced (${workspaceStore.connectedFolderName})`
                : 'Settings'
            }
            aria-label="Settings"
            className="relative w-8 h-8 rounded-[6px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            {hasConnectedSync && (
              <span
                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400"
                aria-hidden="true"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => workspaceStore.setShortcutHelpOpen(true)}
            title="Shortcuts (?)"
            aria-label="Shortcuts"
            className="w-8 h-8 rounded-[6px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
          >
            <Keyboard className="w-4 h-4" />
          </button>
          {signedInUser && authCtx && (
            <button
              type="button"
              onClick={() => void authCtx.signOut()}
              title={`Sign out (${signedInUser.email ?? 'Account'})`}
              aria-label="Sign out"
              className="w-8 h-8 rounded-[6px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>
    );
  }

  return (
    <aside className="w-[228px] shrink-0 h-full bg-[#0E0E10] flex flex-col select-none transition-[width] duration-150">
      {/* Workspace Brand Row + Compact Actions */}
      <div className="h-12 px-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 rounded-[5px] bg-[#5E6AD2] flex items-center justify-center shrink-0">
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-white" fill="none" aria-hidden="true">
              <path
                d="M3 10.5 10.5 3M5.5 13 13 5.5"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <span className="text-[13px] font-semibold text-zinc-100 tracking-tight truncate">
            Cadence
          </span>
        </div>

        <button
          type="button"
          onClick={() => workspaceStore.toggleSidebar()}
          title="Collapse sidebar (⌘\)"
          aria-label="Collapse sidebar"
          className="p-1.5 rounded-[5px] text-muted hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <PanelLeftClose className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Compact Search + Compose row */}
      <div className="px-2.5 pb-2 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => workspaceStore.setCommandPaletteOpen(true)}
          aria-label="Search and commands"
          className="flex-1 h-7 px-2 flex items-center justify-between rounded-[6px] bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] text-[12px] text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Search className="w-3.5 h-3.5 text-muted shrink-0" />
            <span className="truncate">Search</span>
          </span>
          <KbdTokens tokens={getShortcutTokens(actions, 'command:palette')} />
        </button>
        <button
          type="button"
          onClick={() =>
            workspaceStore.activeView === 'projects'
              ? workspaceStore.setCreateProjectOpen(true)
              : workspaceStore.setQuickCreateOpen(true)
          }
          title={workspaceStore.activeView === 'projects' ? 'New project' : 'New issue (C)'}
          aria-label={workspaceStore.activeView === 'projects' ? 'New project' : 'New issue'}
          className="w-7 h-7 shrink-0 rounded-[6px] flex items-center justify-center bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer"
        >
          <SquarePen className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Primary Workspace Views + Favorites + Saved Views (hidden when empty) */}
      <nav
        className="flex-1 px-2 py-1.5 space-y-4 overflow-y-auto"
        aria-label="Workspace navigation"
      >
        {workspaceStore.favorites.length > 0 && (
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => setFavoritesOpen((v) => !v)}
              className="w-full px-2 pb-1 flex items-center gap-1 text-[11px] font-medium text-muted hover:text-zinc-300 cursor-pointer"
            >
              <span>Favorites</span>
              {favoritesOpen ? (
                <ChevronDown className="w-3 h-3 text-muted" />
              ) : (
                <ChevronRight className="w-3 h-3 text-muted" />
              )}
            </button>
            {favoritesOpen &&
              workspaceStore.favorites.map((fav) => {
                if (fav.kind === 'project') {
                  const project = workspaceStore.projectsById.get(fav.id);
                  if (!project) return null;
                  const isActive =
                    workspaceStore.activeView === 'project' &&
                    workspaceStore.activeProjectId === project.id;
                  return (
                    <div
                      key={`fav:project:${project.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => workspaceStore.setView('project', project.id)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        workspaceStore.openContextMenu({
                          kind: 'project',
                          x: e.clientX,
                          y: e.clientY,
                          projectId: project.id,
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          workspaceStore.setView('project', project.id);
                        }
                      }}
                      className={`group w-full h-7.5 px-2 rounded-[6px] flex items-center justify-between text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-white/[0.08] text-zinc-100 font-medium'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <ProjectBadge
                          color={project.color}
                          icon={project.icon}
                          fallbackKey={project.id}
                          size="xs"
                        />
                        <span className="truncate">{project.name}</span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Unfavorite ${project.name}`}
                        title="Remove from Favorites"
                        onClick={(e) => {
                          e.stopPropagation();
                          workspaceStore.toggleFavorite('project', project.id);
                        }}
                        className="p-0.5 rounded-[4px] text-amber-400/80 opacity-60 hover:opacity-100 focus:opacity-100 hover:text-amber-300 transition-opacity cursor-pointer"
                      >
                        <Star className="w-3 h-3" fill="currentColor" />
                      </button>
                    </div>
                  );
                }

                if (fav.kind === 'customView') {
                  const view = workspaceStore.customViews.find((v) => v.id === fav.id);
                  if (!view) return null;
                  const isActive =
                    workspaceStore.activeView === 'custom' &&
                    workspaceStore.activeCustomViewId === view.id;
                  return (
                    <div
                      key={`fav:customView:${view.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => workspaceStore.setView('custom', view.id)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        workspaceStore.openContextMenu({
                          kind: 'view',
                          x: e.clientX,
                          y: e.clientY,
                          viewId: view.id,
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          workspaceStore.setView('custom', view.id);
                        }
                      }}
                      className={`group w-full h-7.5 px-2 rounded-[6px] flex items-center justify-between text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-white/[0.08] text-zinc-100 font-medium'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: view.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{view.name}</span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Unfavorite ${view.name}`}
                        title="Remove from Favorites"
                        onClick={(e) => {
                          e.stopPropagation();
                          workspaceStore.toggleFavorite('customView', view.id);
                        }}
                        className="p-0.5 rounded-[4px] text-amber-400/80 opacity-60 hover:opacity-100 focus:opacity-100 hover:text-amber-300 transition-opacity cursor-pointer"
                      >
                        <Star className="w-3 h-3" fill="currentColor" />
                      </button>
                    </div>
                  );
                }

                const viewId = fav.id as Exclude<ViewId, 'project' | 'projects' | 'custom'>;
                const navMeta = FAVORITE_VIEW_META[viewId];
                if (!navMeta) return null;
                const Icon = navMeta.icon;
                const isActive = workspaceStore.activeView === viewId;
                return (
                  <div
                    key={`fav:view:${viewId}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => workspaceStore.setView(viewId)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        workspaceStore.setView(viewId);
                      }
                    }}
                    className={`group w-full h-7.5 px-2 rounded-[6px] flex items-center justify-between text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-white/[0.08] text-zinc-100 font-medium'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? 'text-zinc-100' : 'text-muted group-hover:text-zinc-300'
                        }`}
                      />
                      <span className="truncate">{navMeta.label}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Unfavorite ${navMeta.label}`}
                      title="Remove from Favorites"
                      onClick={(e) => {
                        e.stopPropagation();
                        workspaceStore.toggleFavorite('view', viewId);
                      }}
                      className="p-0.5 rounded-[4px] text-amber-400/80 opacity-60 hover:opacity-100 focus:opacity-100 hover:text-amber-300 transition-opacity cursor-pointer"
                    >
                      <Star className="w-3 h-3" fill="currentColor" />
                    </button>
                  </div>
                );
              })}
          </div>
        )}

        {/* Workspace Primary Navigation */}
        <div className="space-y-0.5">
          <div className="px-2 pb-1 text-[11px] font-medium text-muted">Workspace</div>
          {PRIMARY_NAV_ITEMS.filter((item) => !multiDomain || item.id === 'triage').map((item) => {
            const Icon = item.icon;
            const isActive =
              item.id === 'active'
                ? isIssuesSectionActive && (!multiDomain || workspaceStore.activeDomainId === null)
                : workspaceStore.activeView === item.id && workspaceStore.activeDomainId === null;
            const tokens = getShortcutTokens(actions, item.actionId);
            const count = item.actionableCount ? counts[item.id] : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => workspaceStore.setView(item.id, undefined, { domainId: null })}
                className={`group w-full h-7.5 px-2 rounded-[6px] flex items-center justify-between text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-white/[0.08] text-zinc-100 font-medium'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-zinc-100' : 'text-muted group-hover:text-zinc-300'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span className="hidden group-hover:inline-flex">
                    <KbdTokens tokens={tokens} />
                  </span>
                  {count > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isActive ? 'text-zinc-300' : 'text-[#8A94F0]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </span>
              </button>
            );
          })}

          {multiDomain && (
            <button
              type="button"
              onClick={() => workspaceStore.setView('active', undefined, { domainId: null })}
              className={`group w-full h-7.5 px-2 rounded-[6px] flex items-center justify-between text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                isIssuesSectionActive && workspaceStore.activeDomainId === null
                  ? 'bg-white/[0.08] text-zinc-100 font-medium'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Layers
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isIssuesSectionActive && workspaceStore.activeDomainId === null
                      ? 'text-zinc-100'
                      : 'text-muted group-hover:text-zinc-300'
                  }`}
                />
                <span className="truncate">All Issues</span>
              </span>
              <span className="hidden group-hover:inline-flex shrink-0">
                <KbdTokens tokens={getShortcutTokens(actions, 'nav:active')} />
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => workspaceStore.setView('projects', undefined, { domainId: null })}
            className={`group w-full h-7.5 px-2 rounded-[6px] flex items-center justify-between text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
              isProjectsActive && (!multiDomain || workspaceStore.activeDomainId === null)
                ? 'bg-white/[0.08] text-zinc-100 font-medium'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <FolderKanban
                className={`w-3.5 h-3.5 shrink-0 ${
                  isProjectsActive && (!multiDomain || workspaceStore.activeDomainId === null)
                    ? 'text-zinc-100'
                    : 'text-muted group-hover:text-zinc-300'
                }`}
              />
              <span className="truncate">{multiDomain ? 'All Projects' : 'Projects'}</span>
            </span>
            <span className="hidden group-hover:inline-flex shrink-0">
              <KbdTokens tokens={getShortcutTokens(actions, 'nav:projects')} />
            </span>
          </button>
        </div>

        {/* Scoped Domain Sections (visible when > 1 domain) */}
        {multiDomain && (
          <div className="space-y-2">
            <div className="px-2 flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted">Domains</span>
              <button
                type="button"
                onClick={() => workspaceStore.openSettings('domains')}
                title="Manage domains"
                aria-label="Manage domains"
                className="p-0.5 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
            {domains.map((domain) => {
              const isOpen = !collapsedDomains[domain.id];
              const domainIssuesActive =
                isIssuesSectionActive && workspaceStore.activeDomainId === domain.id;
              const domainProjectsActive =
                workspaceStore.activeView === 'projects' &&
                workspaceStore.activeDomainId === domain.id;
              return (
                <div key={domain.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedDomains((prev) => ({
                        ...prev,
                        [domain.id]: !prev[domain.id],
                      }))
                    }
                    className="w-full h-7 px-2 rounded-[6px] flex items-center justify-between text-[12px] font-medium text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.04] cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <ProjectBadge
                        color={domain.color}
                        icon={domain.icon}
                        fallbackKey={domain.id}
                        size="xs"
                      />
                      <span className="truncate">{domain.name}</span>
                      <span className="text-[10px] font-mono text-muted shrink-0">
                        {domain.key}
                      </span>
                    </span>
                    {isOpen ? (
                      <ChevronDown className="w-3 h-3 text-muted shrink-0" />
                    ) : (
                      <ChevronRight className="w-3 h-3 text-muted shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="pl-5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          workspaceStore.setView('active', undefined, { domainId: domain.id })
                        }
                        className={`w-full h-7 px-2 rounded-[6px] flex items-center gap-2 text-[12px] transition-colors cursor-pointer ${
                          domainIssuesActive
                            ? 'bg-white/[0.08] text-zinc-100 font-medium'
                            : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5 text-muted shrink-0" />
                        <span className="truncate">Issues</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          workspaceStore.setView('projects', undefined, { domainId: domain.id })
                        }
                        className={`w-full h-7 px-2 rounded-[6px] flex items-center gap-2 text-[12px] transition-colors cursor-pointer ${
                          domainProjectsActive
                            ? 'bg-white/[0.08] text-zinc-100 font-medium'
                            : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                        }`}
                      >
                        <FolderKanban className="w-3.5 h-3.5 text-muted shrink-0" />
                        <span className="truncate">Projects</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Saved Custom Views Section (hidden when empty like Favorites) */}
        {workspaceStore.customViews.length > 0 && (
          <div className="space-y-0.5">
            <div className="px-2 pb-1 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
                <Bookmark className="w-3 h-3" />
                <span>Views</span>
              </span>
              <button
                type="button"
                onClick={() => workspaceStore.setSaveViewOpen(true)}
                title="Save current view"
                aria-label="Save current view"
                className="p-0.5 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {workspaceStore.customViews.map((view) => {
              const isActive =
                workspaceStore.activeView === 'custom' &&
                workspaceStore.activeCustomViewId === view.id;
              const isRenaming = renamingViewId === view.id;

              return (
                <div
                  key={view.id}
                  onClick={() => {
                    if (isRenaming) return;
                    workspaceStore.setView('custom', view.id);
                  }}
                  onContextMenu={(e) => {
                    if (isRenaming) return;
                    e.preventDefault();
                    e.stopPropagation();
                    workspaceStore.openContextMenu({
                      kind: 'view',
                      x: e.clientX,
                      y: e.clientY,
                      viewId: view.id,
                    });
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (isRenaming) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      workspaceStore.setView('custom', view.id);
                    }
                  }}
                  className={`group w-full h-7.5 px-2 rounded-[6px] flex items-center justify-between text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-white/[0.08] text-zinc-100 font-medium'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className="w-2 h-2 rounded-[2px] shrink-0"
                      style={{ backgroundColor: view.color }}
                      aria-hidden="true"
                    />
                    {isRenaming ? (
                      <input
                        type="text"
                        autoFocus
                        value={viewRenameDraft}
                        onChange={(e) => setViewRenameDraft(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.stopPropagation();
                            workspaceStore.renameCustomView(view.id, viewRenameDraft);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            viewRenameCancelRef.current = true;
                            workspaceStore.startRenameCustomView(null);
                          }
                        }}
                        onBlur={() => {
                          if (viewRenameCancelRef.current) {
                            viewRenameCancelRef.current = false;
                            return;
                          }
                          if (viewRenameDraft.trim()) {
                            workspaceStore.renameCustomView(view.id, viewRenameDraft);
                          } else {
                            workspaceStore.startRenameCustomView(null);
                          }
                        }}
                        aria-label={`Rename view ${view.name}`}
                        className="w-full h-6 px-1.5 -mx-1 rounded-[4px] bg-[#0B0C0F] border border-[#5E6AD2]/80 text-[12px] font-medium text-zinc-100 focus:outline-none"
                      />
                    ) : (
                      <span className="truncate">{view.name}</span>
                    )}
                  </span>
                  {!isRenaming && (
                    <button
                      type="button"
                      title={`Options for ${view.name}`}
                      aria-label={`Options for ${view.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        workspaceStore.openContextMenu({
                          kind: 'view',
                          x: rect.right,
                          y: rect.bottom + 4,
                          viewId: view.id,
                        });
                      }}
                      className="p-0.5 rounded-[4px] text-muted hover:text-zinc-200 hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </nav>

      {/* Consolidated Footer: Settings, Templates + Shortcuts */}
      <div className="p-2 border-t border-white/[0.05] space-y-0.5">
        <button
          type="button"
          onClick={() => workspaceStore.openSettings('statuses')}
          className="w-full h-7.5 px-2 rounded-[6px] flex items-center justify-between text-[12px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Settings className="w-3.5 h-3.5 text-muted shrink-0" />
            <span className="truncate">Settings</span>
          </span>
          {hasConnectedSync && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
              title={`Synced · ${workspaceStore.connectedFolderName}`}
              aria-label="Folder sync connected"
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => workspaceStore.setTemplateManagerOpen(true)}
          className="w-full h-7.5 px-2 rounded-[6px] flex items-center justify-between text-[12px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <FileText className="w-3.5 h-3.5 text-muted shrink-0" />
            <span className="truncate">Templates</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => workspaceStore.setShortcutHelpOpen(true)}
          className="w-full h-7.5 px-2 rounded-[6px] flex items-center justify-between text-[12px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Keyboard className="w-3.5 h-3.5 text-muted" />
            <span>Shortcuts</span>
          </span>
          <KbdTokens tokens={getShortcutTokens(actions, 'help:shortcuts')} />
        </button>

        {signedInUser && authCtx && (
          <div className="pt-1.5 mt-1.5 border-t border-white/[0.05] px-2 py-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {signedInUser.photoURL && !avatarFailed ? (
                <img
                  src={signedInUser.photoURL}
                  alt={signedInUser.displayName || signedInUser.email || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-6 h-6 rounded-full object-cover shrink-0 border border-white/[0.08]"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-full bg-white/[0.08] border border-white/[0.08] text-[11px] font-medium text-zinc-200 flex items-center justify-center shrink-0"
                >
                  {userInitial}
                </span>
              )}
              <div className="min-w-0 leading-tight">
                <div className="text-[12px] font-medium text-zinc-200 truncate">
                  {signedInUser.displayName || signedInUser.email || 'Owner'}
                </div>
                <div className="text-[10px] text-muted truncate">
                  {authCtx.workspace?.name || 'Personal'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void authCtx.signOut()}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-[5px] text-muted hover:text-zinc-100 hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
});
