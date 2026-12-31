import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { workspaceStore } from '../store/workspaceStore';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';

describe('Linked property navigation vs editing inside Issue Details', () => {
  it('opens project and milestone details from table row chips without opening inline pickers', () => {
    const project = {
      id: 'proj_dae',
      name: 'Hiring - DA/E - 1011',
      color: '#5E6AD2',
      icon: 'users',
      description: 'Recruiting track',
      status: 'in_progress' as const,
      priority: 'medium' as const,
      targetDate: Date.UTC(2026, 11, 31),
      labels: [],
      milestones: [
        { id: 'ms_screen', title: 'Technical Screen', targetDate: null, completed: false },
      ],
    };

    resetWorkspaceStore({
      projects: [project],
      issues: [
        makeIssue({
          id: 'ENG-1',
          number: 1,
          title: 'Interview candidate',
          status: 'in_progress',
          projectId: project.id,
          milestoneId: 'ms_screen',
        }),
      ],
      viewConfigs: {
        active: makeDisplayConfig({
          groupBy: 'none',
          visibleProperties: ['status', 'priority', 'project', 'milestone'],
        }),
      },
      activeView: 'active',
    });

    const { unmount } = render(<App />);

    // Clicking the Project chip navigates to Project details (NOT project picker)
    fireEvent.click(screen.getByRole('button', { name: `Open project ${project.name}` }));
    expect(workspaceStore.pickerMode).toBeNull();
    expect(workspaceStore.activeView).toBe('project');
    expect(workspaceStore.activeProjectId).toBe(project.id);
    unmount();

    // Re-open Active list and test Milestone chip click
    workspaceStore.setView('active');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open milestone Technical Screen' }));
    expect(workspaceStore.pickerMode).toBeNull();
    expect(workspaceStore.activeView).toBe('project');
    expect(workspaceStore.activeProjectId).toBe(project.id);
    expect(workspaceStore.activeMilestoneFilterId).toBe('ms_screen');
  });

  it('edits project via pill, previews project on > hover, and navigates on > click inside IssueDetailPane', () => {
    const project = {
      id: 'proj_dae',
      name: 'Hiring - DA/E - 1011',
      color: '#5E6AD2',
      icon: 'users',
      description: 'Recruiting track',
      status: 'in_progress' as const,
      priority: 'medium' as const,
      targetDate: Date.UTC(2026, 11, 31),
      labels: [],
      milestones: [
        { id: 'ms_screen', title: 'Technical Screen', targetDate: null, completed: false },
      ],
    };

    resetWorkspaceStore({
      projects: [project],
      issues: [
        makeIssue({
          id: 'ENG-1',
          number: 1,
          title: 'Interview candidate',
          status: 'in_progress',
          projectId: project.id,
          milestoneId: 'ms_screen',
        }),
        makeIssue({
          id: 'ENG-2',
          number: 2,
          title: 'Offer review',
          status: 'done',
          projectId: project.id,
        }),
      ],
      activeView: 'active',
    });

    workspaceStore.openIssueDetail('ENG-1');
    render(<App />);

    // Clicking the project pill opens the project picker to change it
    fireEvent.click(screen.getByTitle('Change project (⇧P)'));
    expect(workspaceStore.pickerMode).toBe('project');
    workspaceStore.closePicker();

    // Hovering '>' button shows the project preview card with ID, name, and progress
    const openProjBtn = screen.getByRole('button', { name: `Open project ${project.name}` });
    fireEvent.mouseEnter(openProjBtn);
    const preview = screen.getByRole('tooltip');
    expect(preview).toHaveTextContent(project.id);
    expect(preview).toHaveTextContent(project.name);
    expect(preview).toHaveTextContent('of 2');

    // Clicking '>' navigates straight to that project's details
    fireEvent.click(openProjBtn);
    expect(workspaceStore.openIssueId).toBeNull();
    expect(workspaceStore.activeView).toBe('project');
    expect(workspaceStore.activeProjectId).toBe(project.id);
  });
});
