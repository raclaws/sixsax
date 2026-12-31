import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { IssueDetailPane } from '../components/IssueDetailPane';
import {
  formatDueDateLabel,
  getDueState,
  workspaceStore,
} from '../store/workspaceStore';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';

describe('Sprint A (v1.3a) Core UX & Linear Parity', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return 720;
      },
    });
  });

  it('enforces Linear due-date urgency rules (Today + Overdue = red/overdue, 1-3d = soon/amber, done = muted null)', () => {
    const now = new Date();
    const todayNoon = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      12,
      0,
      0
    ).getTime();
    const yesterday = todayNoon - 24 * 3600 * 1000;
    const tomorrow = todayNoon + 24 * 3600 * 1000;
    const inFiveDays = todayNoon + 5 * 24 * 3600 * 1000;

    expect(formatDueDateLabel(todayNoon)).toBe('Today');
    expect(formatDueDateLabel(tomorrow)).toBe('Tomorrow');

    expect(getDueState(yesterday, 'todo')).toBe('overdue');
    expect(getDueState(todayNoon, 'in_progress')).toBe('overdue');
    expect(getDueState(tomorrow, 'todo')).toBe('soon');
    expect(getDueState(inFiveDays, 'todo')).toBe('upcoming');

    expect(getDueState(yesterday, 'done')).toBeNull();
    expect(getDueState(todayNoon, 'canceled')).toBeNull();
  });

  it('supports cross-status collapsible sub-issue nesting without duplicating child rows in other groups', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({
          id: 'ENG-1',
          number: 1,
          title: 'Parent In Progress',
          status: 'in_progress',
          sortOrder: 100,
        }),
        makeIssue({
          id: 'ENG-2',
          number: 2,
          title: 'Child Todo Step',
          status: 'todo',
          parentId: 'ENG-1',
          sortOrder: 200,
        }),
        makeIssue({
          id: 'ENG-3',
          number: 3,
          title: 'Child Done Step',
          status: 'done',
          parentId: 'ENG-1',
          sortOrder: 300,
        }),
      ],
      activeView: 'all',
      viewConfigs: {
        all: makeDisplayConfig({
          groupBy: 'status',
          showCompleted: true,
          subIssueMode: 'nested',
        }),
      },
    });

    // Collapsed by default: only ENG-1 visible in visualOrderedIds
    expect(workspaceStore.visualOrderedIds).toEqual(['ENG-1']);

    // Expand ENG-1: both Todo and Done children nest directly under ENG-1, with no duplicate rows
    workspaceStore.setParentExpanded('ENG-1', true);
    expect(workspaceStore.visualOrderedIds).toEqual(['ENG-1', 'ENG-2', 'ENG-3']);

    // When parent is filtered out, child is promoted cleanly
    workspaceStore.addFilterRule({
      field: 'status',
      operator: 'is',
      value: 'todo',
    });
    expect(workspaceStore.visualOrderedIds).toEqual(['ENG-2']);
  });

  it('supports 1-level Label Groups with exclusive single-select replacement and undo on group delete', () => {
    resetWorkspaceStore({
      labelGroups: [
        {
          id: 'grp_stage',
          name: 'Stage',
          scope: 'issue',
          exclusive: true,
        },
        {
          id: 'grp_tags',
          name: 'Tags',
          scope: 'issue',
          exclusive: false,
        },
      ],
      labels: [
        { id: 'lbl_a', name: 'Waiting', color: '#F59E0B', scope: 'issue', groupId: 'grp_stage' },
        { id: 'lbl_b', name: 'Executive', color: '#EF4444', scope: 'issue', groupId: 'grp_stage' },
        { id: 'lbl_c', name: 'Meeting', color: '#EAB308', scope: 'issue', groupId: 'grp_tags' },
        { id: 'lbl_d', name: 'UrgentTag', color: '#3B82F6', scope: 'issue', groupId: 'grp_tags' },
      ],
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, labels: ['lbl_a', 'lbl_c'] }),
      ],
    });

    // Exclusive group swaps lbl_a -> lbl_b while preserving lbl_c from other group
    workspaceStore.toggleLabelOnIssues(['ENG-1'], 'lbl_b');
    expect(workspaceStore.issuesById.get('ENG-1')?.labels).toEqual(['lbl_c', 'lbl_b']);

    // Non-exclusive group allows selecting both lbl_c and lbl_d
    workspaceStore.toggleLabelOnIssues(['ENG-1'], 'lbl_d');
    expect(workspaceStore.issuesById.get('ENG-1')?.labels).toEqual([
      'lbl_c',
      'lbl_b',
      'lbl_d',
    ]);

    // Deleting a label group unassigns its groupId from labels and restores on undo
    workspaceStore.deleteLabelGroup('grp_stage');
    expect(workspaceStore.labelsById.get('lbl_b')?.groupId).toBeNull();
    expect(workspaceStore.undo()).toBe(true);
    expect(workspaceStore.labelsById.get('lbl_b')?.groupId).toBe('grp_stage');
  });

  it('refocuses on right-click and lets outside left-click dismiss ContextMenu AND focus the clicked row', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'First Target', status: 'todo', sortOrder: 100 }),
        makeIssue({ id: 'ENG-2', number: 2, title: 'Second Target', status: 'todo', sortOrder: 200 }),
      ],
      activeView: 'all',
      viewConfigs: {
        all: makeDisplayConfig({ groupBy: 'none', subIssueMode: 'nested' }),
      },
    });

    render(<App />);

    // Right-clicking ENG-2 refocuses activeIssueId onto ENG-2 and opens context menu
    fireEvent.contextMenu(screen.getByText('Second Target'));
    expect(workspaceStore.activeIssueId).toBe('ENG-2');
    expect(screen.getByRole('menu', { name: /ENG-2 context menu/i })).toBeInTheDocument();

    // Left-clicking outside on ENG-1 dismisses ContextMenu AND triggers pointerdown focus on ENG-1
    // without triggering the row's onClick open action on that same dismissal click
    const firstTargetEl = screen.getByText('First Target');
    fireEvent.pointerDown(firstTargetEl, { button: 0 });
    fireEvent.click(firstTargetEl, { button: 0 });
    expect(screen.queryByRole('menu', { name: /ENG-2 context menu/i })).not.toBeInTheDocument();
    expect(workspaceStore.activeIssueId).toBe('ENG-1');
    expect(workspaceStore.openIssueId).toBeNull();

    // A second click now opens ENG-1 normally
    fireEvent.click(firstTargetEl, { button: 0 });
    expect(workspaceStore.openIssueId).toBe('ENG-1');
  });

  it('renders 2-row header tabs, saved custom view top tabs, and Favorites pinning', () => {
    resetWorkspaceStore({
      customViews: [
        {
          id: 'cv_exec',
          name: 'Executive Queue',
          color: '#EF4444',
          filters: [{ id: 'f1', field: 'priority', operator: 'is', value: 'urgent' }],
          display: makeDisplayConfig({ groupBy: 'none' }),
          createdAt: 1000,
        },
      ],
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'Critical Fix', status: 'in_progress', priority: 'urgent' }),
      ],
      activeView: 'active',
    });

    render(<App />);

    const viewTabs = screen.getByRole('tablist', { name: 'Issue views' });
    expect(within(viewTabs).getByRole('tab', { name: 'Active' })).toHaveAttribute('aria-selected', 'true');
    expect(within(viewTabs).getByRole('tab', { name: 'Backlog' })).toBeInTheDocument();
    expect(within(viewTabs).getByRole('tab', { name: 'All Issues' })).toBeInTheDocument();

    const customTab = within(viewTabs).getByRole('tab', { name: 'Executive Queue' });
    fireEvent.click(customTab);
    expect(workspaceStore.activeView).toBe('custom');
    expect(workspaceStore.activeCustomViewId).toBe('cv_exec');

    // Pin current custom view to Favorites via header star button
    fireEvent.click(screen.getByRole('button', { name: 'Add to favorites' }));
    expect(workspaceStore.isFavorited('customView', 'cv_exec')).toBe(true);
    expect(screen.getByText('Favorites')).toBeInTheDocument();

    // Removing the custom view automatically cleans up its Favorite entry
    act(() => {
      workspaceStore.deleteCustomView('cv_exec');
    });
    expect(workspaceStore.isFavorited('customView', 'cv_exec')).toBe(false);
  });

  it('renders IssueDetailPane sub-issue display popover (Order by + Always hide completed sub-issues) and accurate progress', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'Parent Feature', status: 'in_progress' }),
        makeIssue({
          id: 'ENG-2',
          number: 2,
          title: 'Completed Child',
          status: 'done',
          priority: 'low',
          parentId: 'ENG-1',
          sortOrder: 100,
        }),
        makeIssue({
          id: 'ENG-3',
          number: 3,
          title: 'Urgent Open Child',
          status: 'todo',
          priority: 'urgent',
          parentId: 'ENG-1',
          sortOrder: 200,
        }),
      ],
      activeView: 'all',
    });

    const parent = workspaceStore.issuesById.get('ENG-1')!;
    render(<IssueDetailPane issue={parent} positionIndex={0} totalInView={3} />);

    // Both children appear initially and count shows 1/2
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getByText('Completed Child')).toBeInTheDocument();
    expect(screen.getByText('Urgent Open Child')).toBeInTheDocument();
    expect(screen.getByText('Completed Child').className).not.toContain('line-through');

    // Open Sub-issue display options popover and toggle Always hide completed sub-issues
    fireEvent.click(screen.getByRole('button', { name: 'Sub-issue display options' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Always hide completed sub-issues/i }));

    expect(workspaceStore.hideCompletedSubIssues).toBe(true);
    expect(screen.queryByText('Completed Child')).not.toBeInTheDocument();
    expect(screen.getByText('Urgent Open Child')).toBeInTheDocument();
    // Header progress count stays accurate even when completed child is hidden
    expect(screen.getByText('1/2')).toBeInTheDocument();
  });

  it('shows hidden-issues footer when display options hide completed issues and prefills QuickCreate via group + button', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'Open Task', status: 'todo' }),
        makeIssue({ id: 'ENG-2', number: 2, title: 'Done Task', status: 'done' }),
      ],
      activeView: 'all',
      viewConfigs: {
        all: makeDisplayConfig({ groupBy: 'status', showCompleted: false }),
      },
    });

    render(<App />);

    expect(screen.getByText(/issue hidden by display options/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show options' }));
    expect(workspaceStore.isDisplayOptionsOpen).toBe(true);

    // Close Display Options popover and click '+' on Todo group header
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Add issue to Todo' }));
    expect(workspaceStore.isQuickCreateOpen).toBe(true);
    expect(workspaceStore.quickCreateDefaults?.status).toBe('todo');
  });

  it('renders Linear-style Scope / Started / Completed progress metrics in ProjectDetailsSidebar', () => {
    resetWorkspaceStore({
      projects: [
        {
          id: 'proj_metrics',
          name: 'Hiring Metrics',
          description: '',
          overview: '',
          color: '#5E6AD2',
          status: 'in_progress',
          priority: 'medium',
          health: null,
          startDate: null,
          targetDate: null,
          milestones: [],
          labels: [],
          updates: [],
          resources: [],
          updatedAt: 1000,
        },
      ],
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, projectId: 'proj_metrics', status: 'todo' }),
        makeIssue({ id: 'ENG-2', number: 2, projectId: 'proj_metrics', status: 'in_progress' }),
        makeIssue({ id: 'ENG-3', number: 3, projectId: 'proj_metrics', status: 'done' }),
      ],
      activeView: 'project',
      activeProjectId: 'proj_metrics',
    });

    render(<App />);

    const sidebar = screen.getByRole('complementary', { name: 'Project details' });
    expect(within(sidebar).getByText('Scope')).toBeInTheDocument();
    expect(within(sidebar).getByText('Started')).toBeInTheDocument();
    expect(within(sidebar).getByText('Completed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Write first project update' })).toBeInTheDocument();
  });
});
