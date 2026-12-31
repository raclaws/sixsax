import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { runInAction } from 'mobx';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import {
  ALL_DEFAULT_LABELS,
  createDefaultProjectDisplay,
  DEFAULT_LABEL_GROUPS,
  DEFAULT_PROJECTS,
} from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import { Project } from '../types/issue';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';

function resetSprintA1State() {
  runInAction(() => {
    workspaceStore.issueDetailsOpen = false;
    workspaceStore.projectsDetailsOpen = false;
    workspaceStore.projectsDisplay = createDefaultProjectDisplay();
    workspaceStore.projectsSearchQuery = '';
    workspaceStore.projectAdHocFilters = [];
    workspaceStore.savedProjectViews = [];
    workspaceStore.activeSavedProjectViewId = null;
    workspaceStore.createProjectDefaults = null;
  });
}

describe('Sprint A1 (v1.3a1) Linear Parity Polish & Step 5 Stress Checks', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return 720;
      },
    });
    resetSprintA1State();
  });

  it('ProjectOverviewPane removes duplicate View issues CTA and renders collapsible Milestones accordion with inline description editing', () => {
    const project: Project = {
      ...DEFAULT_PROJECTS[0],
      id: 'proj-ms',
      name: 'Milestone Parity Project',
      milestones: [
        {
          id: 'ms-1',
          title: 'Alpha Launch',
          description: 'Initial internal cut',
          targetDate: null,
          completed: false,
        },
      ],
    };

    resetWorkspaceStore({
      projects: [project],
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, projectId: project.id, milestoneId: 'ms-1' }),
        makeIssue({ id: 'ENG-2', number: 2, projectId: project.id, milestoneId: null }),
      ],
      activeView: 'project',
      activeProjectId: project.id,
    });
    resetSprintA1State();

    render(<App />);

    // No duplicate top-right "View issues (2)" button on Overview tab
    expect(
      screen.queryByRole('button', { name: /View issues \(2\)/i })
    ).not.toBeInTheDocument();

    // Milestones accordion renders when milestones exist (scope outside complementary sidebar)
    const mainEl = screen.getByRole('main');
    const overviewAccordion = within(mainEl)
      .getAllByRole('button', { name: /Alpha Launch/i })
      .find((el) => el.closest('aside') === null)!;
    expect(overviewAccordion).toBeInTheDocument();
    expect(screen.getByText(/1 issue · 0%/i)).toBeInTheDocument();

    // Expand milestone and edit its description inline
    fireEvent.click(overviewAccordion);
    const descArea = screen.getByDisplayValue('Initial internal cut');
    fireEvent.change(descArea, { target: { value: 'Updated alpha scope notes' } });
    fireEvent.blur(descArea);

    expect(
      workspaceStore.projectsById.get(project.id)?.milestones[0].description
    ).toBe('Updated alpha scope notes');

    // Mark complete toggles milestone state
    fireEvent.click(screen.getByRole('button', { name: /Mark complete/i }));
    expect(
      workspaceStore.projectsById.get(project.id)?.milestones[0].completed
    ).toBe(true);
  });

  it('ProjectDetailsSidebar includes a No milestone filter row using __none__ sentinel', () => {
    const project: Project = {
      ...DEFAULT_PROJECTS[0],
      id: 'proj-none-ms',
      name: 'Filter Milestone Project',
      milestones: [
        {
          id: 'ms-a',
          title: 'Phase One',
          targetDate: null,
          completed: false,
        },
      ],
    };

    resetWorkspaceStore({
      projects: [project],
      issues: [
        makeIssue({
          id: 'ENG-10',
          number: 10,
          title: 'Assigned to phase one',
          projectId: project.id,
          milestoneId: 'ms-a',
        }),
        makeIssue({
          id: 'ENG-11',
          number: 11,
          title: 'Unassigned backlog task',
          projectId: project.id,
          milestoneId: null,
        }),
      ],
      activeView: 'project',
      activeProjectId: project.id,
    });
    resetSprintA1State();
    runInAction(() => {
      workspaceStore.projectTab = 'issues';
      workspaceStore.projectIssuesDetailsOpen = true;
    });

    render(<App />);

    const aside = screen.getByRole('complementary', { name: 'Project details' });
    const noMilestoneBtn = within(aside).getByRole('button', {
      name: /No milestone/i,
    });
    fireEvent.click(noMilestoneBtn);

    expect(workspaceStore.activeMilestoneFilterId).toBe('__none__');
    expect(workspaceStore.filteredIssues.map((i) => i.id)).toEqual(['ENG-11']);
    expect(
      screen.getByRole('button', { name: 'Clear milestone filter' })
    ).toBeInTheDocument();
  });

  it('DisplayOptionsPopover toggles Show triage issues and resets defaults on Issue Views', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-20', number: 20, title: 'Active task', status: 'todo' }),
        makeIssue({ id: 'ENG-21', number: 21, title: 'Incoming triage', status: 'triage' }),
      ],
      activeView: 'all',
      viewConfigs: {
        all: makeDisplayConfig({ groupBy: 'none', showTriage: true }),
      },
    });
    resetSprintA1State();

    render(<App />);
    expect(workspaceStore.filteredIssues).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /Display/i }));
    const triageToggle = screen.getByLabelText(/Show triage issues/i);
    fireEvent.click(triageToggle);

    expect(workspaceStore.filteredIssues.map((i) => i.id)).toEqual(['ENG-20']);

    fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));
    expect(workspaceStore.currentDisplay.showTriage).toBe(true);
    expect(workspaceStore.filteredIssues).toHaveLength(2);
  });

  it('Issue View Details (⌘I) drawer rolls up live counts and quick-filters on click', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-30', number: 30, status: 'todo', priority: 'urgent' }),
        makeIssue({ id: 'ENG-31', number: 31, status: 'in_progress', priority: 'high' }),
        makeIssue({ id: 'ENG-32', number: 32, status: 'in_progress', priority: 'urgent' }),
      ],
      activeView: 'active',
    });
    resetSprintA1State();

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Details/i }));
    const drawer = screen.getByRole('complementary', { name: 'View details' });

    fireEvent.click(within(drawer).getByRole('tab', { name: 'Priorities' }));
    const urgentRow = within(drawer).getByRole('button', { name: /Urgent/i });
    expect(urgentRow).toHaveTextContent('2');

    fireEvent.click(urgentRow);
    expect(workspaceStore.filteredIssues.map((i) => i.id)).toEqual([
      'ENG-30',
      'ENG-32',
    ]);

    // Clicking again clears the quick filter
    fireEvent.click(within(drawer).getByRole('button', { name: /Urgent/i }));
    expect(workspaceStore.filteredIssues).toHaveLength(3);
  });

  it('ProjectsOverview supports grouping by Health & Label group, Board mode, Save view tabs, and Details quick-filter', () => {
    const buGroup = {
      id: 'grp-bu',
      name: 'Business Unit',
      scope: 'project' as const,
      exclusive: false,
    };
    const lblCore = {
      id: 'lbl-core',
      name: 'Core Platform',
      color: '#5E6AD2',
      scope: 'project' as const,
      groupId: 'grp-bu',
    };

    const projects: Project[] = [
      {
        ...DEFAULT_PROJECTS[0],
        id: 'p-1',
        name: 'Alpha Sync',
        status: 'in_progress',
        health: 'on_track',
        labels: ['lbl-core'],
      },
      {
        ...DEFAULT_PROJECTS[1],
        id: 'p-2',
        name: 'Beta Billing',
        status: 'planned',
        health: 'at_risk',
        labels: [],
      },
    ];

    resetWorkspaceStore({
      projects,
      labels: [...ALL_DEFAULT_LABELS, lblCore],
      labelGroups: [...DEFAULT_LABEL_GROUPS, buGroup],
      activeView: 'projects',
    });
    resetSprintA1State();

    render(<App />);

    // Open Display popover -> group by Health -> switch to Board
    fireEvent.click(screen.getByRole('button', { name: /Display/i }));
    const groupSelect = screen.getByLabelText('Group projects by');
    fireEvent.change(groupSelect, { target: { value: 'health' } });
    fireEvent.click(screen.getByRole('button', { name: 'Board' }));
    expect(workspaceStore.currentProjectDisplay.groupBy).toBe('health');
    expect(workspaceStore.currentProjectDisplay.layoutMode).toBe('board');
    expect(screen.getAllByText('On track').length).toBeGreaterThan(0);
    expect(screen.getAllByText('At risk').length).toBeGreaterThan(0);

    // Group by Label group
    fireEvent.change(groupSelect, { target: { value: 'labelGroup' } });
    expect(workspaceStore.currentProjectDisplay.groupBy).toBe('labelGroup');
    expect(screen.getAllByText('Core Platform').length).toBeGreaterThan(0);

    // Close Display popover
    fireEvent.keyDown(window, { key: 'Escape' });

    // Open Details drawer & click "At risk" row to filter
    fireEvent.click(screen.getByRole('button', { name: /Details/i }));
    const drawer = screen.getByRole('complementary', { name: 'Projects details' });
    fireEvent.click(within(drawer).getByRole('button', { name: /At risk/i }));
    expect(workspaceStore.filteredProjects.map((p) => p.id)).toEqual(['p-2']);

    // Save current filtered view -> appears as a pinned Row 2 tab
    fireEvent.click(screen.getByRole('button', { name: /Save view/i }));
    const nameInput = screen.getByPlaceholderText(/e\.g\./i);
    fireEvent.change(nameInput, { target: { value: 'At Risk Watch' } });
    fireEvent.submit(nameInput.closest('form')!);

    const tablist = screen.getByRole('tablist', { name: 'Project views' });
    expect(
      within(tablist).getByRole('tab', { name: /At Risk Watch/i })
    ).toBeInTheDocument();

    // Switching back to All projects restores both projects
    fireEvent.click(within(tablist).getByRole('tab', { name: 'All projects' }));
    expect(workspaceStore.filteredProjects).toHaveLength(2);
  });

  it('Step 5 stress check: handles 320 issues, long names, 0 rows empty states, and mouse + keyboard flows', () => {
    const longTitle =
      'Extremely long cross-platform synchronization architecture milestone title designed to verify truncation and narrow viewport safety without layout overflow';
    const manyIssues = Array.from({ length: 320 }, (_, idx) =>
      makeIssue({
        id: `ENG-${idx + 1}`,
        number: idx + 1,
        title: idx === 0 ? longTitle : `Stress issue ${idx + 1}`,
        status: idx % 3 === 0 ? 'todo' : idx % 3 === 1 ? 'in_progress' : 'done',
        priority: idx % 4 === 0 ? 'urgent' : 'medium',
        sortOrder: (idx + 1) * 100,
      })
    );

    resetWorkspaceStore({
      issues: manyIssues,
      projects: [],
      activeView: 'all',
      viewConfigs: { all: makeDisplayConfig({ groupBy: 'none', showCompleted: true }) },
    });
    resetSprintA1State();

    render(<App />);
    expect(workspaceStore.filteredIssues).toHaveLength(320);

    // Details rollup reflects all 320 rows accurately
    fireEvent.click(screen.getByRole('button', { name: /Details/i }));
    const issueDrawer = screen.getByRole('complementary', { name: 'View details' });
    expect(issueDrawer).toHaveTextContent('320');

    // Keyboard-only path: switch to Projects via g -> p, see 0-row empty state
    act(() => {
      fireEvent.keyDown(window, { key: 'g' });
    });
    act(() => {
      fireEvent.keyDown(window, { key: 'p' });
    });
    expect(workspaceStore.activeView).toBe('projects');
    expect(screen.getByText('No active projects yet')).toBeInTheDocument();

    // Keyboard-only path: Cmd+I toggles Projects Details drawer, Cmd+B toggles Board/List
    act(() => {
      fireEvent.keyDown(window, { key: 'i', metaKey: true });
    });
    expect(workspaceStore.projectsDetailsOpen).toBe(true);
    expect(
      screen.getByRole('complementary', { name: 'Projects details' })
    ).toBeInTheDocument();

    act(() => {
      fireEvent.keyDown(window, { key: 'b', metaKey: true });
    });
    expect(workspaceStore.currentProjectDisplay.layoutMode).toBe('board');

    // Shift+V opens Display popover, Escape closes it cleanly
    act(() => {
      fireEvent.keyDown(window, { key: 'V', shiftKey: true });
    });
    expect(workspaceStore.isDisplayOptionsOpen).toBe(true);

    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(workspaceStore.isDisplayOptionsOpen).toBe(false);
  });
});
