import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { ContextMenu } from '../components/ContextMenu';
import { VirtualizedIssueList } from '../components/VirtualizedIssueList';
import { workspaceStore } from '../store/workspaceStore';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';

describe('Logged Regression Reproductions (v1.1/v1.2 follow-ups)', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return 720;
      },
    });
  });

  it('Bug 1: sub-issue created from IssueDetailPane inside Triage remains visible nested under parent in the list', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({
          id: 'ENG-10',
          number: 10,
          title: 'Triage Parent Issue',
          status: 'triage',
        }),
      ],
      activeView: 'triage',
      viewConfigs: {
        triage: makeDisplayConfig({ groupBy: 'priority', subIssueMode: 'nested' }),
      },
    });

    render(<App />);

    // Open parent issue details, add a sub-issue, and return to the Triage list
    fireEvent.click(screen.getByText('Triage Parent Issue'));
    fireEvent.click(screen.getByRole('button', { name: /Add sub-issue/i }));
    const subInput = screen.getByPlaceholderText(/Sub-issue title/i);
    fireEvent.change(subInput, { target: { value: 'Nested Triage Child' } });
    fireEvent.keyDown(subInput, { key: 'Enter' });

    // Confirm it appears in Details
    expect(screen.getByText('Nested Triage Child')).toBeInTheDocument();

    // Return to list
    fireEvent.click(screen.getByText('Back').closest('button')!);

    // Expected: newly created nested sub-issue appears in the list view, not only in Details
    expect(screen.getByText('Nested Triage Child')).toBeInTheDocument();
  });

  it('Bug 2: right-clicking an issue row renders a ContextMenu with opaque surface background and border', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({
          id: 'ENG-20',
          number: 20,
          title: 'Right-click Target Issue',
          status: 'todo',
        }),
      ],
      activeView: 'all',
      viewConfigs: {
        all: makeDisplayConfig({ groupBy: 'none', subIssueMode: 'nested' }),
      },
    });

    render(
      <>
        <VirtualizedIssueList />
        <ContextMenu />
      </>
    );

    const rowTitle = screen.getByText('Right-click Target Issue');
    fireEvent.contextMenu(rowTitle);

    const menu = screen.getByRole('menu', { name: /ENG-20 context menu/i });
    expect(menu).toBeInTheDocument();
    expect(menu.className).toContain('bg-[#151821]');
    expect(menu.className).toContain('border');
    expect(workspaceStore.contextMenu?.kind).toBe('issue');
  });

  it('Bug 1 follow-up: setParentIssue reactively nests child under parent in VirtualizedIssueList under manual sort', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-30', number: 30, title: 'Manual Parent', status: 'todo', sortOrder: 100 }),
        makeIssue({ id: 'ENG-31', number: 31, title: 'Manual Child', status: 'todo', sortOrder: 200 }),
      ],
      activeView: 'all',
      viewConfigs: {
        all: makeDisplayConfig({ groupBy: 'none', sortBy: 'manual', subIssueMode: 'nested' }),
      },
    });

    render(<VirtualizedIssueList />);
    expect(screen.queryByRole('button', { name: /Collapse sub-issues/i })).not.toBeInTheDocument();

    act(() => {
      workspaceStore.setParentIssue(['ENG-31'], 'ENG-30');
    });
    expect(screen.getByRole('button', { name: /Collapse sub-issues/i })).toBeInTheDocument();
  });
});
