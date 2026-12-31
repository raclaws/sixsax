import { fireEvent, render, screen, within } from '@testing-library/react';
import { runInAction } from 'mobx';
import { describe, expect, it, vi } from 'vitest';
import { ContextMenu } from '../components/ContextMenu';
import { ContextualPicker } from '../components/ContextualPicker';
import { VirtualizedIssueList } from '../components/VirtualizedIssueList';
import { workspaceStore } from '../store/workspaceStore';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';

describe('Wide status command dialog and cascading context menus', () => {
  it('opens status as a wide centered dialog with ID · Title pill, no description, no footer, and 0 hotkey for triage', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({
          id: 'ENG-42',
          number: 42,
          title: 'Refine status command dialog',
          status: 'todo',
        }),
      ],
      workflowStates: [
        {
          id: 'triage',
          name: 'Triage',
          category: 'triage',
          color: '#F59E0B',
          position: 0,
          description: 'Should not appear in picker',
        },
        {
          id: 'backlog',
          name: 'Backlog',
          category: 'backlog',
          color: '#71717A',
          position: 0,
          description: 'Hidden backlog description',
        },
        {
          id: 'todo',
          name: 'Todo',
          category: 'unstarted',
          color: '#A1A1AA',
          position: 0,
          description: 'Hidden todo description',
        },
        {
          id: 'done',
          name: 'Done',
          category: 'completed',
          color: '#5E6AD2',
          position: 0,
          description: 'Hidden done description',
        },
      ],
      activeView: 'active',
    });

    const onClose = vi.fn();
    render(
      <ContextualPicker
        mode="status"
        targetLabel="ENG-42"
        targetIds={['ENG-42']}
        projectTargetId={null}
        anchor={{ top: 100, left: 100, right: 120, bottom: 120 }}
        onClose={onClose}
      />
    );

    const dialog = screen.getByRole('dialog', {
      name: 'Change status for ENG-42',
    });
    expect(dialog.className).toContain('max-w-[620px]');
    expect(
      within(dialog).getByText('ENG-42 · Refine status command dialog')
    ).toBeInTheDocument();
    expect(
      within(dialog).getByPlaceholderText('Change status...')
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText('Hidden backlog description')
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByText('Manage issue statuses...')
    ).not.toBeInTheDocument();

    // Triage row gets '0' hotkey, ordered non-triage statuses get sequential 1..N
    const triageRow = within(dialog).getByRole('button', { name: /Triage/ });
    expect(within(triageRow).getByText('0')).toBeInTheDocument();
    const todoRow = within(dialog).getByRole('button', { name: /Todo/ });
    expect(within(todoRow).getByText('1')).toBeInTheDocument();
    const backlogRow = within(dialog).getByRole('button', { name: /Backlog/ });
    expect(within(backlogRow).getByText('2')).toBeInTheDocument();

    // Digit hotkey commits when query is empty
    const input = within(dialog).getByPlaceholderText('Change status...');
    fireEvent.keyDown(input, { key: '0' });
    expect(workspaceStore.issuesById.get('ENG-42')?.status).toBe('triage');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('opens wide centered status dialog when clicking status icon in table rows', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({
          id: 'ENG-7',
          number: 7,
          title: 'Clickable table status',
          status: 'todo',
        }),
      ],
      viewConfigs: {
        active: makeDisplayConfig({
          groupBy: 'none',
          visibleProperties: ['status', 'priority'],
        }),
      },
      activeView: 'active',
    });

    render(<VirtualizedIssueList />);
    fireEvent.click(screen.getByTitle('Status: Todo (S)'));
    expect(workspaceStore.pickerMode).toBe('status');
    expect(workspaceStore.pickerAnchor).toBeNull();
  });

  it('renders headerless grouped context menu with cascading Status submenu and layered Esc dismissal', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({
          id: 'ENG-11',
          number: 11,
          title: 'Primary target',
          status: 'todo',
        }),
        makeIssue({
          id: 'ENG-12',
          number: 12,
          title: 'Secondary target',
          status: 'todo',
        }),
      ],
      activeView: 'active',
    });

    runInAction(() => {
      workspaceStore.openContextMenu({
        kind: 'issue',
        issueId: 'ENG-11',
        x: 200,
        y: 120,
      });
    });

    render(<ContextMenu />);
    const parentMenu = screen.getByRole('menu', {
      name: 'ENG-11 context menu',
    });

    // Headerless: issue ID is not rendered as a header row inside the menu
    expect(within(parentMenu).queryByText('ENG-11')).not.toBeInTheDocument();
    // Grouped submenus present
    expect(
      within(parentMenu).getByRole('menuitem', { name: /More properties/ })
    ).toBeInTheDocument();
    expect(
      within(parentMenu).getByRole('menuitem', { name: /Copy/ })
    ).toBeInTheDocument();
    expect(
      within(parentMenu).getByRole('menuitem', { name: /Open/ })
    ).toBeInTheDocument();

    // Opening Status shows cascading submenu without closing parent menu
    fireEvent.click(within(parentMenu).getByRole('menuitem', { name: /Status/ }));
    expect(workspaceStore.contextMenu).not.toBeNull();
    const subInput = screen.getByPlaceholderText('Change status...');
    expect(subInput).toBeInTheDocument();

    // Esc inside submenu dismisses only the submenu first
    fireEvent.keyDown(subInput, { key: 'Escape' });
    expect(
      screen.queryByPlaceholderText('Change status...')
    ).not.toBeInTheDocument();
    expect(workspaceStore.contextMenu).not.toBeNull();

    // Second Esc closes parent menu
    fireEvent.keyDown(parentMenu, { key: 'Escape' });
    expect(workspaceStore.contextMenu).toBeNull();
  });

  it('applies bulk status change across selected issues from cascading submenu', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'One', status: 'todo' }),
        makeIssue({ id: 'ENG-2', number: 2, title: 'Two', status: 'todo' }),
      ],
      activeView: 'active',
    });

    runInAction(() => {
      workspaceStore.selectedIds.clear();
      workspaceStore.selectedIds.add('ENG-1');
      workspaceStore.selectedIds.add('ENG-2');
      workspaceStore.openContextMenu({
        kind: 'issue',
        issueId: 'ENG-1',
        x: 200,
        y: 120,
      });
    });

    render(<ContextMenu />);
    const parentMenu = screen.getByRole('menu', {
      name: '2 selected issues context menu',
    });
    // Single-issue groups hidden for multi-select
    expect(
      within(parentMenu).queryByRole('menuitem', { name: /Copy/ })
    ).not.toBeInTheDocument();
    expect(
      within(parentMenu).queryByRole('menuitem', { name: /Open/ })
    ).not.toBeInTheDocument();

    fireEvent.click(within(parentMenu).getByRole('menuitem', { name: /Status/ }));
    const doneBtn = screen.getByRole('button', { name: /Done/ });
    fireEvent.click(doneBtn);

    expect(workspaceStore.issuesById.get('ENG-1')?.status).toBe('done');
    expect(workspaceStore.issuesById.get('ENG-2')?.status).toBe('done');
    expect(workspaceStore.contextMenu).toBeNull();
  });
});
