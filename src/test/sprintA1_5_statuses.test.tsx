import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { BoardView } from '../components/BoardView';
import { ContextualPicker } from '../components/ContextualPicker';
import { FilterBuilderPopover } from '../components/FilterBuilderPopover';
import { IssueDetailPane } from '../components/IssueDetailPane';
import { QuickCreateModal } from '../components/QuickCreateModal';
import { StatusManagerModal } from '../components/StatusManagerModal';
import { VirtualizedIssueList } from '../components/VirtualizedIssueList';
import { DEFAULT_PROJECTS, DEFAULT_WORKFLOW_STATES } from '../data/seed';
import { validateWorkspaceSnapshot } from '../store/db';
import { mergeWorkspaceSnapshots, parseIssueMarkdownPatch } from '../store/syncEngine';
import { getDueState, workspaceStore } from '../store/workspaceStore';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';

const DAY_MS = 24 * 3600 * 1000;

describe('Sprint A1.5 (v1.3a-status) — Custom Workflow Statuses', () => {
  beforeEach(() => {
    resetWorkspaceStore();
  });

  it('supports category-backed custom workflow statuses (Hiring Pipeline), editing, reordering, and blocks extra Triage states', () => {
    const blockedTriage = workspaceStore.createWorkflowState({
      name: 'Extra Triage',
      category: 'triage',
    });
    expect(blockedTriage).toBeNull();

    const onHold = workspaceStore.createWorkflowState({
      name: 'On-Hold',
      category: 'unstarted',
      color: '#EF4444',
      description: 'Hiring-Pipeline',
    });
    const sourced = workspaceStore.createWorkflowState({
      name: 'Sourced',
      category: 'started',
      color: '#10B981',
      description: 'Hiring-Pipeline',
    });
    const interview = workspaceStore.createWorkflowState({
      name: 'Interview',
      category: 'started',
      color: '#10B981',
      description: 'Hiring-Pipeline',
    });
    const hired = workspaceStore.createWorkflowState({
      name: 'Hired',
      category: 'completed',
      color: '#22C55E',
    });
    const rejected = workspaceStore.createWorkflowState({
      name: 'Rejected',
      category: 'canceled',
      color: '#EF4444',
    });

    expect(onHold?.category).toBe('unstarted');
    expect(sourced?.category).toBe('started');
    expect(interview?.category).toBe('started');
    expect(hired?.category).toBe('completed');
    expect(rejected?.category).toBe('canceled');

    // Reorder Interview before Sourced within 'started'
    expect(workspaceStore.moveWorkflowState(interview!.id, -1)).toBe(true);
    const startedOrder = workspaceStore
      .workflowStatesByCategory('started')
      .map((s) => s.name);
    expect(startedOrder).toEqual(['In Progress', 'Interview', 'Sourced']);

    // Rename & recolor
    expect(
      workspaceStore.updateWorkflowState(interview!.id, {
        name: 'Technical Interview',
        color: '#38BDF8',
        description: 'Eng-Hiring',
      })
    ).toBe(true);
    const updated = workspaceStore.getStatusDef(interview!.id);
    expect(updated.name).toBe('Technical Interview');
    expect(updated.color).toBe('#38BDF8');
    expect(updated.description).toBe('Eng-Hiring');
  });

  it('routes Active, Backlog, Triage, Show Completed, Due Urgency, and Project Progress by StatusCategory', () => {
    const onHold = workspaceStore.createWorkflowState({
      name: 'On-Hold',
      category: 'unstarted',
    })!;
    const interview = workspaceStore.createWorkflowState({
      name: 'Interview',
      category: 'started',
    })!;
    const hired = workspaceStore.createWorkflowState({
      name: 'Hired',
      category: 'completed',
    })!;
    const rejected = workspaceStore.createWorkflowState({
      name: 'Rejected',
      category: 'canceled',
    })!;
    const deferred = workspaceStore.createWorkflowState({
      name: 'Icebox',
      category: 'backlog',
    })!;

    const yesterday = Date.now() - DAY_MS;
    resetWorkspaceStore({
      workflowStates: workspaceStore.workflowStates,
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, status: 'triage', projectId: 'proj_sync', sortOrder: 10 }),
        makeIssue({ id: 'ENG-2', number: 2, status: deferred.id, projectId: 'proj_sync', sortOrder: 20 }),
        makeIssue({ id: 'ENG-3', number: 3, status: onHold.id, projectId: 'proj_sync', sortOrder: 100 }),
        makeIssue({
          id: 'ENG-4',
          number: 4,
          status: interview.id,
          projectId: 'proj_sync',
          milestoneId: 'ms_sync_1',
          dueDate: yesterday,
          focused: true,
          sortOrder: 200,
        }),
        makeIssue({
          id: 'ENG-5',
          number: 5,
          status: hired.id,
          projectId: 'proj_sync',
          milestoneId: 'ms_sync_1',
          dueDate: yesterday,
          sortOrder: 300,
        }),
        makeIssue({
          id: 'ENG-6',
          number: 6,
          status: rejected.id,
          projectId: 'proj_sync',
          dueDate: yesterday,
          sortOrder: 400,
        }),
      ],
      projects: DEFAULT_PROJECTS,
      activeView: 'active',
    });

    // View counts follow categories
    expect(workspaceStore.counts.triage).toBe(1);
    expect(workspaceStore.counts.backlog).toBe(1);
    expect(workspaceStore.counts.active).toBe(3); // On-Hold + Interview + Hired
    expect(workspaceStore.counts.focus).toBe(1);

    // Backlog view includes custom backlog status
    workspaceStore.setView('backlog');
    expect(workspaceStore.filteredIssues.map((i) => i.id)).toEqual(['ENG-2']);

    // Active view includes On-Hold, Interview, Hired; excludes Rejected & Icebox & Triage
    workspaceStore.setView('active');
    expect(workspaceStore.filteredIssues.map((i) => i.id)).toEqual([
      'ENG-3',
      'ENG-4',
      'ENG-5',
    ]);

    // Show completed = false hides Hired & Rejected on All Issues
    workspaceStore.setView('all');
    workspaceStore.updateDisplayConfig({ showCompleted: false });
    expect(workspaceStore.filteredIssues.map((i) => i.id)).toEqual([
      'ENG-1',
      'ENG-2',
      'ENG-3',
      'ENG-4',
    ]);

    // Due-date urgency mutes custom completed/canceled states, flags custom started state
    expect(getDueState(yesterday, 'started')).toBe('overdue');
    expect(getDueState(yesterday, 'completed')).toBeNull();
    expect(getDueState(yesterday, 'canceled')).toBeNull();
    expect(workspaceStore.issuesById.get('ENG-4')?.dueState).toBe('overdue');
    expect(workspaceStore.issuesById.get('ENG-5')?.dueState).toBeNull();
    expect(workspaceStore.issuesById.get('ENG-6')?.dueState).toBeNull();

    // Project & Milestone weighted stats use custom categories (Triage+Icebox+OnHold=3 open, Interview=1 inProgress, Hired=1 done, Rejected=excluded -> total 5)
    const projStats = workspaceStore.getProjectStats('proj_sync');
    expect(projStats.total).toBe(5);
    expect(projStats.inProgress).toBe(1);
    expect(projStats.done).toBe(1);
    expect(projStats.todo).toBe(3);

    const msStats = workspaceStore.getMilestoneStats('proj_sync', 'ms_sync_1');
    expect(msStats).toEqual({
      total: 2,
      inProgress: 1,
      done: 1,
      progressPct: 63,
    });
  });

  it('supports Set default status and applies Issue ordering (First / Last / No action) when advancing status', () => {
    const onHold = workspaceStore.createWorkflowState({
      name: 'On-Hold',
      category: 'unstarted',
    })!;
    const interview = workspaceStore.createWorkflowState({
      name: 'Interview',
      category: 'started',
    })!;

    expect(workspaceStore.setDefaultWorkflowState(onHold.id)).toBe(true);
    expect(workspaceStore.defaultIssueStatusId).toBe(onHold.id);

    // Completed/canceled cannot become default for new issues
    expect(workspaceStore.setDefaultWorkflowState('done')).toBe(false);
    expect(workspaceStore.defaultIssueStatusId).toBe(onHold.id);

    resetWorkspaceStore({
      workflowStates: workspaceStore.workflowStates,
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, status: onHold.id, sortOrder: 1000 }),
        makeIssue({ id: 'ENG-2', number: 2, status: onHold.id, sortOrder: 2000 }),
        makeIssue({ id: 'ENG-3', number: 3, status: interview.id, sortOrder: 3000 }),
      ],
      activeView: 'all',
    });

    // 'first': moving ENG-2 (unstarted) -> Interview (later started) places it before 1000
    workspaceStore.setStatusMoveOrdering('first');
    workspaceStore.patchIssues(['ENG-2'], { status: interview.id }, 'Move to Interview');
    expect(workspaceStore.issuesById.get('ENG-2')?.sortOrder).toBe(0);

    // 'last': moving ENG-1 (unstarted) -> Interview places it after 3000
    workspaceStore.setStatusMoveOrdering('last');
    workspaceStore.patchIssues(['ENG-1'], { status: interview.id }, 'Move to Interview');
    expect(workspaceStore.issuesById.get('ENG-1')?.sortOrder).toBe(4000);

    // 'none': moving ENG-3 (started) -> done leaves sortOrder untouched
    workspaceStore.setStatusMoveOrdering('none');
    workspaceStore.patchIssues(['ENG-3'], { status: 'done' }, 'Complete');
    expect(workspaceStore.issuesById.get('ENG-3')?.sortOrder).toBe(3000);
  });

  it('safely deletes custom status, reassigns issues & filter rules, and fully restores on Z undo', () => {
    const interview = workspaceStore.createWorkflowState({
      name: 'Interview',
      category: 'started',
      color: '#10B981',
    })!;

    resetWorkspaceStore({
      workflowStates: workspaceStore.workflowStates,
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, status: interview.id }),
        makeIssue({ id: 'ENG-2', number: 2, status: 'todo' }),
      ],
      activeView: 'all',
    });

    workspaceStore.addFilterRule({
      field: 'status',
      operator: 'is',
      value: interview.id,
    });
    const customView = workspaceStore.saveCurrentAsCustomView('Pipeline Interviews')!;
    expect(customView.filters[0].value).toBe(interview.id);

    // Cannot delete the sole status in a category
    expect(workspaceStore.deleteWorkflowState('todo')).toBe(false);

    // Deleting custom status reassigns ENG-1 and filters to same-category fallback ('in_progress')
    expect(workspaceStore.deleteWorkflowState(interview.id)).toBe(true);
    expect(workspaceStore.workflowStatesById.has(interview.id)).toBe(false);
    expect(workspaceStore.issuesById.get('ENG-1')?.status).toBe('in_progress');
    expect(workspaceStore.adHocFilters[0].value).toBe('in_progress');
    expect(
      workspaceStore.customViews.find((v) => v.id === customView.id)?.filters[0].value
    ).toBe('in_progress');

    // Undo restores custom status, issue status, and filter rules
    expect(workspaceStore.undo()).toBe(true);
    expect(workspaceStore.workflowStatesById.has(interview.id)).toBe(true);
    expect(workspaceStore.issuesById.get('ENG-1')?.status).toBe(interview.id);
    expect(workspaceStore.adHocFilters[0].value).toBe(interview.id);
    expect(
      workspaceStore.customViews.find((v) => v.id === customView.id)?.filters[0].value
    ).toBe(interview.id);
  });

  it('persists custom statuses across JSON v2 validation, snapshot merge, and Markdown folder sync', async () => {
    const interview = workspaceStore.createWorkflowState({
      name: 'Interview',
      category: 'started',
      color: '#10B981',
      description: 'Hiring-Pipeline',
    })!;

    resetWorkspaceStore({
      workflowStates: workspaceStore.workflowStates,
      issues: [makeIssue({ id: 'ENG-1', number: 1, status: interview.id })],
    });

    const exported = workspaceStore.exportWorkspaceJson();
    expect(exported.workflowStates?.some((s) => s.id === interview.id)).toBe(true);

    // validateWorkspaceSnapshot accepts issues using workflowStates declared in snapshot
    const validated = validateWorkspaceSnapshot(exported);
    expect(validated.issues[0].status).toBe(interview.id);

    // Rejects unknown orphan status not declared in workflowStates
    const badSnapshot = {
      ...exported,
      issues: [{ ...exported.issues[0], status: 'nonexistent_stage' }],
    };
    expect(() => validateWorkspaceSnapshot(badSnapshot)).toThrow(/invalid status/);

    // Merge snapshots retains both default and custom workflowStates
    const remoteSnapshot = {
      ...exported,
      workflowStates: [
        ...DEFAULT_WORKFLOW_STATES,
        {
          id: 'st_offer',
          name: 'Offer',
          color: '#22C55E',
          category: 'started' as const,
          position: 5,
        },
      ],
    };
    const mergeResult = mergeWorkspaceSnapshots(exported, remoteSnapshot);
    expect(mergeResult.merged.workflowStates?.some((s) => s.id === interview.id)).toBe(true);
    expect(mergeResult.merged.workflowStates?.some((s) => s.id === 'st_offer')).toBe(true);

    // Markdown parser accepts custom status IDs when validStatuses set is passed
    const baseIssue = exported.issues[0];
    const parsed = parseIssueMarkdownPatch(
      `---\nid: ${baseIssue.id}\nstatus: ${interview.id}\npriority: high\n---\n\n# ${baseIssue.title}\n`,
      baseIssue,
      new Set(workspaceStore.workflowStates.map((s) => s.id))
    );
    expect(parsed?.status).toBe(interview.id);
  });

  it('renders StatusManagerModal, ContextualPicker, BoardView, VirtualizedIssueList, FilterBuilderPopover, QuickCreateModal & IssueDetailPane with custom statuses', () => {
    const interview = workspaceStore.createWorkflowState({
      name: 'Interview',
      category: 'started',
      color: '#10B981',
      description: 'Hiring-Pipeline',
    })!;
    const rejected = workspaceStore.createWorkflowState({
      name: 'Rejected',
      category: 'canceled',
      color: '#EF4444',
    })!;

    resetWorkspaceStore({
      workflowStates: workspaceStore.workflowStates,
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'Candidate A', status: interview.id }),
        makeIssue({ id: 'ENG-2', number: 2, title: 'Candidate B', status: rejected.id }),
      ],
      activeView: 'all',
      viewConfigs: {
        all: makeDisplayConfig({ groupBy: 'status', layoutMode: 'list' }),
      },
    });
    workspaceStore.focusIssue('ENG-1');

    // 1. StatusManagerModal CRUD + Issue ordering control
    const onCloseManager = () => workspaceStore.setStatusManagerOpen(false);
    const mgr = render(<StatusManagerModal onClose={onCloseManager} />);
    expect(screen.getByText('Issue statuses')).toBeInTheDocument();
    expect(screen.getByText('Interview')).toBeInTheDocument();
    expect(screen.getByText('Hiring-Pipeline')).toBeInTheDocument();

    // Add a new Unstarted state ("On-Hold") via modal UI
    fireEvent.click(screen.getByLabelText('Add status in Unstarted'));
    fireEvent.change(screen.getByPlaceholderText('New unstarted status name...'), {
      target: { value: 'On-Hold' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add status' }));
    expect(
      workspaceStore.workflowStates.some((s) => s.name === 'On-Hold' && s.category === 'unstarted')
    ).toBe(true);

    // Toggle Issue ordering segmented control -> First
    fireEvent.click(screen.getByRole('button', { name: 'First' }));
    expect(workspaceStore.statusMoveOrdering).toBe('first');
    mgr.unmount();

    // 2. ContextualPicker (status mode) shows custom states without description or footer
    const picker = render(
      <ContextualPicker
        mode="status"
        targetLabel="ENG-1"
        targetIds={['ENG-1']}
        projectTargetId={null}
        onClose={() => {}}
      />
    );
    expect(screen.getByText('Interview')).toBeInTheDocument();
    expect(screen.getByText('On-Hold')).toBeInTheDocument();
    expect(screen.queryByText('Manage issue statuses...')).not.toBeInTheDocument();
    picker.unmount();

    // 3. BoardView shows populated custom columns (Interview & Rejected) and hides empty Canceled
    const board = render(<BoardView />);
    expect(screen.getByText('Interview')).toBeInTheDocument();
    expect(screen.getByText('Rejected')).toBeInTheDocument();
    expect(screen.queryByText('Canceled')).not.toBeInTheDocument();
    board.unmount();

    // 4. VirtualizedIssueList Group by Status renders custom status group headers
    const list = render(<VirtualizedIssueList />);
    expect(screen.getByText('Interview')).toBeInTheDocument();
    expect(screen.getByText('Rejected')).toBeInTheDocument();
    list.unmount();

    // 5. FilterBuilderPopover includes custom statuses under Status
    const filter = render(<FilterBuilderPopover onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Status' }));
    expect(screen.getByText('Interview')).toBeInTheDocument();
    expect(screen.getByText('On-Hold')).toBeInTheDocument();
    filter.unmount();

    // 6. QuickCreateModal respects default status and lists custom workflow states
    const onHoldState = workspaceStore.workflowStates.find((s) => s.name === 'On-Hold')!;
    act(() => {
      workspaceStore.setDefaultWorkflowState(onHoldState.id);
    });
    const qc = render(<QuickCreateModal onClose={() => {}} />);
    const statusChip = screen.getByRole('button', { name: `Status: ${onHoldState.name}` });
    expect(statusChip).toBeInTheDocument();
    fireEvent.click(statusChip);
    expect(screen.getByRole('listbox', { name: 'Select issue status' })).toBeInTheDocument();
    expect(screen.getByText('Interview')).toBeInTheDocument();
    qc.unmount();

    // 7. IssueDetailPane shows dynamic status label on Properties & uses custom completed target
    const issue1 = workspaceStore.issuesById.get('ENG-1')!;
    const detail = render(
      <IssueDetailPane issue={issue1} positionIndex={0} totalInView={2} />
    );
    expect(screen.getByText('Interview')).toBeInTheDocument();
    detail.unmount();
  });
});
