import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { runInAction } from 'mobx';
import { ContextualPicker } from '../components/ContextualPicker';
import { CreateProjectModal } from '../components/CreateProjectModal';
import { FilterBuilderPopover } from '../components/FilterBuilderPopover';
import { ProjectHeader } from '../components/ProjectHeader';
import { ProjectsOverview } from '../components/ProjectsOverview';
import { SearchablePicker } from '../components/SearchablePicker';
import { SettingsModal } from '../components/SettingsModal';
import { Sidebar } from '../components/Sidebar';
import { TemplatesManagerModal } from '../components/TemplatesManagerModal';
import { DEFAULT_PROJECT_STATUSES } from '../data/seed';
import { mergeWorkspaceSnapshots } from '../store/syncEngine';
import { workspaceStore } from '../store/workspaceStore';
import { Project } from '../types/issue';
import { makeIssue, resetWorkspaceStore } from './helpers';

function makeProject(overrides: Partial<Project> = {}): Project {
  const now = 1_700_000_000_000;
  return {
    id: 'proj-alpha',
    name: 'Alpha Launch',
    description: 'Alpha release milestone tracking',
    color: '#5E6AD2',
    status: 'planned',
    priority: 'high',
    health: 'on_track',
    startDate: null,
    targetDate: now + 7 * 24 * 3600 * 1000,
    labels: [],
    milestones: [
      {
        id: 'ms-beta',
        title: 'Beta Cut',
        description: 'Internal dogfood ready',
        targetDate: now + 3 * 24 * 3600 * 1000,
        completed: false,
      },
    ],
    updates: [],
    resources: [],
    archived: false,
    updatedAt: now,
    ...overrides,
  };
}

describe('Sprints A2.1 – C1', () => {
  beforeEach(() => {
    const project = makeProject();
    resetWorkspaceStore({
      issues: [
        makeIssue({
          id: 'ENG-1',
          number: 1,
          title: 'Build onboarding',
          projectId: project.id,
          milestoneId: 'ms-beta',
        }),
        makeIssue({
          id: 'ENG-2',
          number: 2,
          title: 'Ship telemetry',
          projectId: project.id,
          description: 'Track key funnel events',
        }),
      ],
      projects: [project],
    });
    runInAction(() => {
      workspaceStore.projectStatuses = DEFAULT_PROJECT_STATUSES.map((s) => ({ ...s }));
      workspaceStore.isSettingsOpen = false;
      workspaceStore.templatePickerMode = null;
      workspaceStore.sidebarCollapsed = false;
      workspaceStore.projectsDetailsOpen = false;
    });
  });

  it('A2.1: SearchablePicker renders split-pane preview, headerChip, and handles Alt+Enter secondaryAction', () => {
    const onSelect = vi.fn();
    const onSecondary = vi.fn();
    const onClose = vi.fn();

    render(
      <SearchablePicker
        variant="dialog"
        ariaLabel="Choose template"
        placeholder="Filter templates..."
        headerChip="Issue template"
        actionLabel="Use template"
        items={[
          { id: 't1', label: 'Bug Report', sublabel: '2 sub-issues' },
          { id: 't2', label: 'Feature Spec', sublabel: '3 sub-issues' },
        ]}
        renderPreview={(item) => <div>Previewing {item.label}</div>}
        secondaryAction={{
          label: 'Manage templates',
          onAction: onSecondary,
        }}
        onSelect={onSelect}
        onClose={onClose}
      />
    );

    expect(screen.getByText('Issue template')).toBeInTheDocument();
    expect(screen.getByText('Previewing Bug Report')).toBeInTheDocument();
    expect(screen.getByText('Use template')).toBeInTheDocument();

    const input = screen.getByPlaceholderText('Filter templates...');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getByText('Previewing Feature Spec')).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter', altKey: true });
    expect(onSecondary).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('A2.1: ContextualPicker uses split-pane preview only for rich entity modes', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <ContextualPicker
        mode="project"
        targetLabel="ENG-1"
        targetIds={['ENG-1']}
        projectTargetId={null}
        onClose={onClose}
      />
    );

    expect(screen.getByText('ENG-1 · Build onboarding')).toBeInTheDocument();
    expect(screen.getByText('Move')).toBeInTheDocument();
    expect(screen.getByText('Clears this assignment')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'ArrowDown' });
    expect(screen.getByText('Alpha release milestone tracking')).toBeInTheDocument();

    // Atomic picker stays compact without split-pane preview footer
    rerender(
      <ContextualPicker
        mode="priority"
        targetLabel="ENG-1"
        targetIds={['ENG-1']}
        projectTargetId={null}
        onClose={onClose}
      />
    );
    expect(screen.getByText('Set priority for ENG-1')).toBeInTheDocument();
    expect(screen.queryByText('Move')).not.toBeInTheDocument();

    // Milestone, parent, relation, duplicate all use split-pane preview
    for (const richMode of ['milestone', 'parent', 'relation', 'duplicate'] as const) {
      rerender(
        <ContextualPicker
          mode={richMode}
          targetLabel="ENG-1"
          targetIds={['ENG-1']}
          projectTargetId={null}
          onClose={onClose}
        />
      );
      expect(screen.getByText('Esc')).toBeInTheDocument();
    }
  });

  it('A2.1: workspaceStore tracks templatePickerMode in hasOverlayOpen and closeTopOverlay()', () => {
    expect(workspaceStore.hasOverlayOpen).toBe(false);
    workspaceStore.setTemplatePickerMode('issue');
    expect(workspaceStore.hasOverlayOpen).toBe(true);
    workspaceStore.closeTopOverlay();
    expect(workspaceStore.templatePickerMode).toBeNull();
    expect(workspaceStore.hasOverlayOpen).toBe(false);
  });

  it('A2.1: TemplatesManagerModal uses searchable pickers and 2-step Escape', () => {
    const onClose = vi.fn();
    render(<TemplatesManagerModal onClose={onClose} />);

    const dialog = screen.getByRole('dialog', { name: 'Manage templates' });
    expect(dialog.querySelectorAll('select')).toHaveLength(0);

    // Clicking New template focuses an editable input inside dialog
    fireEvent.click(screen.getByRole('button', { name: /New issue template/i }));
    const nameInput = screen.getByPlaceholderText('e.g. Bug report');
    nameInput.focus();
    expect(document.activeElement).toBe(nameInput);

    // First Esc blurs input back to dialog without closing
    fireEvent.keyDown(nameInput, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    // Second Esc on dialog dismisses modal
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('B1: Sidebar collapses footer to Settings + Shortcuts and hides empty Views', () => {
    render(
      <Sidebar
        actions={[]}
        onExportBackup={vi.fn()}
        onTriggerImport={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Shortcuts' })).toBeInTheDocument();
    expect(screen.queryByText('Manage labels')).not.toBeInTheDocument();
    expect(screen.queryByText('Sync & Vault')).not.toBeInTheDocument();
    expect(screen.queryByText('Views')).not.toBeInTheDocument();
    expect(screen.queryByText('Save current view...')).not.toBeInTheDocument();
  });

  it('B1 + C1: SettingsModal switches across Statuses (Issues | Projects), Labels, Templates, and Data & Sync', () => {
    const onClose = vi.fn();
    const onExport = vi.fn();
    const onImport = vi.fn();

    runInAction(() => {
      workspaceStore.openSettings('statuses');
    });

    render(
      <SettingsModal
        onClose={onClose}
        onExportBackup={onExport}
        onTriggerImport={onImport}
      />
    );

    expect(screen.getByText('Issue statuses')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /^Projects/i }));
    expect(screen.getByText('Project statuses')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Labels' }));
    expect(screen.getByRole('button', { name: /Issue labels/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Templates' }));
    expect(screen.getByRole('button', { name: /New issue template/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Data & Sync' }));
    fireEvent.click(screen.getByRole('button', { name: 'Export JSON' }));
    expect(onExport).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Import JSON' }));
    expect(onImport).toHaveBeenCalledTimes(1);
  });

  it('C1: Custom ProjectStatusDef CRUD, Set default, reassignment on delete, undo, and sync merge', () => {
    const created = workspaceStore.createProjectStatus({
      name: 'Discovery',
      category: 'planned',
      color: '#8B8E98',
    });
    expect(created).not.toBeNull();
    if (!created) return;

    workspaceStore.setDefaultProjectStatus(created.id);
    expect(workspaceStore.defaultProjectStatusId).toBe(created.id);

    const p = workspaceStore.projects[0];
    workspaceStore.updateProject(p.id, { status: created.id });
    expect(workspaceStore.projects[0].status).toBe(created.id);

    // Deleting a populated custom status reassigns projects to fallback and supports undo
    const deleted = workspaceStore.deleteProjectStatus(created.id);
    expect(deleted).toBe(true);
    expect(workspaceStore.projects[0].status).toBe('planned');
    expect(workspaceStore.projectStatuses.some((s) => s.id === created.id)).toBe(false);

    workspaceStore.undo();
    expect(workspaceStore.projectStatuses.some((s) => s.id === created.id)).toBe(true);
    expect(workspaceStore.projects[0].status).toBe(created.id);

    // Snapshot merge preserves custom project status definitions
    const localSnap = workspaceStore.exportWorkspaceJson();
    const remoteStatus = {
      id: 'proj_remote_qa',
      name: 'QA Gate',
      category: 'started' as const,
      color: '#5E6AD2',
      position: 2,
      updatedAt: Date.now() + 5000,
    };
    const merged = mergeWorkspaceSnapshots(localSnap, {
      ...localSnap,
      projectStatuses: [...(localSnap.projectStatuses ?? []), remoteStatus],
    });
    expect(
      merged.merged.projectStatuses?.some((s) => s.id === 'proj_remote_qa')
    ).toBe(true);
  });

  it('C1: ProjectsOverview, ProjectHeader, CreateProjectModal, FilterBuilderPopover, and ContextualPicker render custom project statuses dynamically', () => {
    const custom = workspaceStore.createProjectStatus({
      name: 'Discovery',
      category: 'backlog',
      color: '#60A5FA',
    });
    expect(custom).not.toBeNull();
    if (!custom) return;

    workspaceStore.updateProject('proj-alpha', { status: custom.id });

    // ProjectsOverview has no duplicate Row 2 New project button and shows custom status name
    const overview = render(<ProjectsOverview />);
    expect(overview.getByText('Discovery')).toBeInTheDocument();
    expect(
      overview.queryByRole('button', { name: 'New project' })
    ).not.toBeInTheDocument();
    overview.unmount();

    // ProjectHeader shows custom status name
    const header = render(<ProjectHeader project={workspaceStore.projects[0]} />);
    expect(header.getByText('Discovery')).toBeInTheDocument();
    header.unmount();

    // CreateProjectModal picker shows custom status
    const create = render(<CreateProjectModal onClose={vi.fn()} />);
    fireEvent.click(create.getByRole('button', { name: 'Project status' }));
    expect(create.getByText('Discovery')).toBeInTheDocument();
    create.unmount();

    // FilterBuilderPopover (projects mode) shows custom status
    const filter = render(
      <FilterBuilderPopover mode="projects" onClose={vi.fn()} />
    );
    fireEvent.click(within(filter.container).getByRole('button', { name: 'Status' }));
    expect(filter.getByText('Discovery')).toBeInTheDocument();
    filter.unmount();

    // ContextualPicker (projectStatus mode) shows custom status without footer link
    const picker = render(
      <ContextualPicker
        mode="projectStatus"
        targetLabel="Alpha Launch"
        targetIds={[]}
        projectTargetId="proj-alpha"
        onClose={vi.fn()}
      />
    );
    expect(picker.getByText('Discovery')).toBeInTheDocument();
    expect(picker.queryByText('Manage project statuses...')).not.toBeInTheDocument();
  });

  it('keeps collapsed group headers visible when every group is toggled closed', async () => {
    const { VirtualizedIssueList } = await import('../components/VirtualizedIssueList');
    runInAction(() => {
      workspaceStore.updateDisplayConfig({ groupBy: 'status', showEmptyGroups: false });
      workspaceStore.collapsedGroups.clear();
    });

    render(<VirtualizedIssueList />);
    const todoHeader = screen.getByText('Todo');
    expect(screen.getByText('Build onboarding')).toBeInTheDocument();

    fireEvent.click(todoHeader);
    expect(screen.queryByText('Build onboarding')).not.toBeInTheDocument();
    expect(screen.getByText('Todo')).toBeInTheDocument();
    expect(screen.queryByText('No issues yet')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Todo'));
    expect(screen.getByText('Build onboarding')).toBeInTheDocument();
  });
});
