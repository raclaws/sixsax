import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { workspaceStore } from '../store/workspaceStore';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';

describe('Focus removal and Linear-style Issues view tabs & shortcuts', () => {
  it('removes Focus from sidebar navigation, issue rows, and view tabs', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'Ship pill tabs', status: 'in_progress' }),
      ],
      activeView: 'active',
    });

    render(<App />);

    const nav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(within(nav).queryByRole('button', { name: /Focus/i })).not.toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Triage/i })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Issues/i })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Projects/i })).toBeInTheDocument();

    expect(screen.queryByTitle(/Add to Focus/i)).not.toBeInTheDocument();
    expect(screen.queryByTitle(/Remove from Focus/i)).not.toBeInTheDocument();

    const viewTabs = screen.getByRole('tablist', { name: 'Issue views' });
    expect(within(viewTabs).queryByRole('tab', { name: 'Focus' })).not.toBeInTheDocument();
    expect(within(viewTabs).queryByRole('tab', { name: 'Triage' })).not.toBeInTheDocument();
    expect(within(viewTabs).getByRole('tab', { name: 'Active' })).toBeInTheDocument();
    expect(within(viewTabs).getByRole('tab', { name: 'Backlog' })).toBeInTheDocument();
    expect(within(viewTabs).getByRole('tab', { name: 'All Issues' })).toBeInTheDocument();
  });

  it('shows Linear-style View <label> Alt <#> tooltip on tab hover', () => {
    resetWorkspaceStore({
      issues: [makeIssue({ id: 'ENG-1', number: 1, title: 'Alpha', status: 'todo' })],
      customViews: [
        {
          id: 'cv_gtd',
          name: 'GTD',
          color: '#38BDF8',
          filters: [],
          display: makeDisplayConfig({ groupBy: 'none' }),
          createdAt: 1000,
        },
      ],
      activeView: 'active',
    });

    render(<App />);

    const viewTabs = screen.getByRole('tablist', { name: 'Issue views' });
    const allTab = within(viewTabs).getByRole('tab', { name: 'All Issues' });
    fireEvent.mouseEnter(allTab);

    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveTextContent('View All Issues');
    expect(tooltip).toHaveTextContent('Alt');
    expect(tooltip).toHaveTextContent('3');

    fireEvent.mouseLeave(allTab);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('switches across Issues tabs via Alt+Digit1..9 (macOS Option safe) and navigates to Issues on G E', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'Alpha', status: 'in_progress' }),
        makeIssue({ id: 'ENG-2', number: 2, title: 'Beta', status: 'backlog' }),
      ],
      customViews: [
        {
          id: 'cv_one',
          name: 'Pipelines',
          color: '#22C55E',
          filters: [],
          display: makeDisplayConfig({ groupBy: 'none' }),
          createdAt: 1000,
        },
      ],
      activeView: 'projects',
    });

    render(<App />);

    // G -> E navigates directly to Issues ('active')
    fireEvent.keyDown(window, { key: 'g' });
    fireEvent.keyDown(window, { key: 'e' });
    expect(workspaceStore.activeView).toBe('active');

    // Alt+2 (with macOS Option-style key character) -> Backlog
    fireEvent.keyDown(window, { key: '™', code: 'Digit2', altKey: true });
    expect(workspaceStore.activeView).toBe('backlog');

    // Alt+3 -> All Issues
    fireEvent.keyDown(window, { key: '£', code: 'Digit3', altKey: true });
    expect(workspaceStore.activeView).toBe('all');

    // Alt+4 -> First saved custom view
    fireEvent.keyDown(window, { key: '¢', code: 'Digit4', altKey: true });
    expect(workspaceStore.activeView).toBe('custom');
    expect(workspaceStore.activeCustomViewId).toBe('cv_one');

    // Alt+1 -> Active
    fireEvent.keyDown(window, { key: '¡', code: 'Digit1', altKey: true });
    expect(workspaceStore.activeView).toBe('active');
  });
});
