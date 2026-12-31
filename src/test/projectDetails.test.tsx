import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { workspaceStore } from '../store/workspaceStore';
import { Project } from '../types/issue';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';

function makeRichProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'proj_sync',
    name: 'Offline Sync & Vault',
    description: 'Local-first IndexedDB persistence and encrypted vault.',
    overview: [
      'Architectural spec for offline sync.',
      '- [ ] Verify PBKDF2 key derivation',
      '- [x] Confirm conflict-free merge',
    ].join('\n'),
    color: '#5E6AD2',
    status: 'in_progress',
    priority: 'high',
    health: 'on_track',
    startDate: 1_700_000_000_000,
    targetDate: 1_710_000_000_000,
    milestones: [
      {
        id: 'ms_alpha',
        title: 'Alpha Vault',
        description: 'Encrypt and decrypt snapshots locally',
        targetDate: 1_705_000_000_000,
        completed: false,
      },
      {
        id: 'ms_beta',
        title: 'Beta Folder Sync',
        description: 'Bidirectional Markdown folder sync',
        targetDate: 1_708_000_000_000,
        completed: false,
      },
    ],
    labels: ['lbl_feature'],
    updates: [
      {
        id: 'upd_init',
        health: 'on_track',
        body: 'Initial storage layer benchmarked.',
        createdAt: 1_701_000_000_000,
      },
    ],
    resources: [
      {
        id: 'res_spec',
        title: 'Architecture Notes',
        url: 'https://example.com/sync-spec',
        createdAt: 1_701_000_000_000,
      },
    ],
    updatedAt: 1_701_000_000_000,
    ...overrides,
  };
}

describe('Project Details, Overview, Health Updates, Resources & Milestone Filtering', () => {
  beforeEach(() => {
    resetWorkspaceStore({
      projects: [makeRichProject()],
      issues: [
        makeIssue({
          id: 'ENG-1',
          number: 1,
          title: 'Build WebCrypto vault envelope',
          projectId: 'proj_sync',
          milestoneId: 'ms_alpha',
          status: 'in_progress',
          estimate: 3,
          sortOrder: 1000,
        }),
        makeIssue({
          id: 'ENG-2',
          number: 2,
          title: 'Watch local Markdown directory',
          projectId: 'proj_sync',
          milestoneId: 'ms_beta',
          status: 'todo',
          estimate: 5,
          sortOrder: 2000,
        }),
        makeIssue({
          id: 'ENG-3',
          number: 3,
          title: 'Unassigned project task',
          projectId: 'proj_sync',
          milestoneId: null,
          status: 'done',
          estimate: 2,
          sortOrder: 3000,
        }),
      ],
      activeView: 'project',
      activeProjectId: 'proj_sync',
      viewConfigs: {
        'project:proj_sync': makeDisplayConfig({
          groupBy: 'none',
          showCompleted: true,
        }),
      },
    });
  });

  describe('Store mutations & undo', () => {
    it('adds health updates, restores prior health on delete & undo, and toggles checklists', () => {
      const added = workspaceStore.addProjectUpdate(
        'proj_sync',
        'at_risk',
        '- [ ] Audit File System Access API fallback'
      );
      expect(added).not.toBeNull();
      const projAfterAdd = workspaceStore.projectsById.get('proj_sync')!;
      expect(projAfterAdd.health).toBe('at_risk');
      expect(projAfterAdd.updates?.[0].id).toBe(added!.id);

      // Toggle checklist inside the newly posted update
      workspaceStore.toggleChecklistInProjectUpdate('proj_sync', added!.id, 0);
      expect(
        workspaceStore.projectsById.get('proj_sync')?.updates?.[0].body
      ).toBe('- [x] Audit File System Access API fallback');

      // Delete the update -> falls back to previous update's health ('on_track')
      workspaceStore.deleteProjectUpdate('proj_sync', added!.id);
      expect(workspaceStore.projectsById.get('proj_sync')?.health).toBe('on_track');
      expect(workspaceStore.projectsById.get('proj_sync')?.updates).toHaveLength(1);

      // Undo restores both the deleted update and 'at_risk' health
      workspaceStore.undo();
      expect(workspaceStore.projectsById.get('proj_sync')?.health).toBe('at_risk');
      expect(workspaceStore.projectsById.get('proj_sync')?.updates).toHaveLength(2);
    });

    it('validates http/https URLs for resources, supports delete + undo, and reorders milestones', () => {
      const rejected = workspaceStore.addProjectResource(
        'proj_sync',
        'XSS Attempt',
        'javascript:alert(1)'
      );
      expect(rejected).toBeNull();
      expect(workspaceStore.toast?.message).toContain('http:// or https://');

      const added = workspaceStore.addProjectResource(
        'proj_sync',
        'Linear Docs',
        'https://linear.app/docs/projects'
      );
      expect(added).not.toBeNull();
      expect(workspaceStore.projectsById.get('proj_sync')?.resources).toHaveLength(2);

      workspaceStore.deleteProjectResource('proj_sync', added!.id);
      expect(workspaceStore.projectsById.get('proj_sync')?.resources).toHaveLength(1);

      workspaceStore.undo();
      expect(workspaceStore.projectsById.get('proj_sync')?.resources).toHaveLength(2);

      // Reorder milestones
      workspaceStore.moveMilestone('proj_sync', 'ms_beta', -1);
      expect(
        workspaceStore.projectsById.get('proj_sync')?.milestones.map((m) => m.id)
      ).toEqual(['ms_beta', 'ms_alpha']);
    });

    it('toggles checklists in project overview and computes estimate points in project stats', () => {
      workspaceStore.toggleChecklistInProjectOverview('proj_sync', 1);
      expect(workspaceStore.projectsById.get('proj_sync')?.overview).toContain(
        '- [x] Verify PBKDF2 key derivation'
      );

      const stats = workspaceStore.getProjectStats('proj_sync');
      expect(stats.pointsTotal).toBe(10);
      expect(stats.pointsDone).toBe(2);
    });
  });

  describe('Project Overview, Details Sidebar (⌘I), Health Updates & Milestone Filter UI', () => {
    it('opens Overview by default, omits individual projects from sidebar, toggles Details with ⌘I, posts updates, and filters by milestone', () => {
      render(<App />);

      // Sidebar keeps a single Projects entry without listing every individual project
      const nav = screen.getByRole('navigation', { name: 'Workspace navigation' });
      expect(within(nav).getByRole('button', { name: /Projects/i })).toBeInTheDocument();
      expect(
        within(nav).queryByRole('button', { name: /Offline Sync & Vault/i })
      ).not.toBeInTheDocument();

      // Clicking/opening a project defaults to the Overview tab + Details sidebar
      expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.queryByLabelText('Search issues')).not.toBeInTheDocument();
      expect(
        screen.getByText('Architectural spec for offline sync.')
      ).toBeInTheDocument();

      const sidebar = screen.getByRole('complementary', {
        name: 'Project details',
      });
      expect(sidebar).toBeInTheDocument();
      expect(within(sidebar).getByText('2/10 pts')).toBeInTheDocument();
      expect(within(sidebar).getByText('Architecture Notes')).toBeInTheDocument();

      // Post a status update marking project At risk
      fireEvent.click(screen.getByRole('button', { name: 'New update' }));
      fireEvent.click(screen.getByRole('button', { name: 'At risk' }));
      fireEvent.change(screen.getByLabelText('Project update body'), {
        target: { value: 'File picker permissions need browser retry handling.' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Post update' }));

      expect(
        screen.getByText('File picker permissions need browser retry handling.')
      ).toBeInTheDocument();
      expect(workspaceStore.projectsById.get('proj_sync')?.health).toBe('at_risk');

      // Add a new external resource from ProjectDetailsSidebar
      fireEvent.click(within(sidebar).getByRole('button', { name: 'Add link' }));
      fireEvent.change(within(sidebar).getByLabelText('Resource URL'), {
        target: { value: 'https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto' },
      });
      fireEvent.change(within(sidebar).getByLabelText('Resource title'), {
        target: { value: 'MDN SubtleCrypto' },
      });
      fireEvent.click(within(sidebar).getByRole('button', { name: 'Add' }));
      expect(
        within(sidebar).getByRole('link', { name: /MDN SubtleCrypto/i })
      ).toHaveAttribute(
        'href',
        'https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto'
      );

      // Toggle Overview Details sidebar closed & open via ⌘I
      fireEvent.keyDown(window, { key: 'i', metaKey: true });
      expect(
        screen.queryByRole('complementary', { name: 'Project details' })
      ).not.toBeInTheDocument();
      fireEvent.keyDown(window, { key: 'i', metaKey: true });
      expect(
        screen.getByRole('complementary', { name: 'Project details' })
      ).toBeInTheDocument();

      // Click "View issues" on Alpha Vault milestone -> switches to Issues tab filtered to ENG-1
      const viewButtons = screen.getAllByRole('button', { name: 'View issues' });
      fireEvent.click(viewButtons[0]);

      expect(workspaceStore.projectTab).toBe('issues');
      expect(workspaceStore.activeMilestoneFilterId).toBe('ms_alpha');
      expect(screen.getByText('Build WebCrypto vault envelope')).toBeInTheDocument();
      expect(
        screen.queryByText('Watch local Markdown directory')
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('complementary', { name: 'Project details' })
      ).not.toBeInTheDocument();

      // Press ⌘I on Issues tab to reveal ProjectDetailsSidebar
      fireEvent.keyDown(window, { key: 'i', metaKey: true });
      expect(
        screen.getByRole('complementary', { name: 'Project details' })
      ).toBeInTheDocument();

      // Clear milestone filter in ProjectHeader -> all project issues appear again
      fireEvent.click(
        screen.getByRole('button', { name: 'Clear milestone filter' })
      );
      expect(workspaceStore.activeMilestoneFilterId).toBeNull();
      expect(screen.getByText('Watch local Markdown directory')).toBeInTheDocument();

      // Verify Projects Overview shows the updated "At risk" health label
      act(() => {
        workspaceStore.setView('projects');
      });
      expect(screen.getByText('At risk')).toBeInTheDocument();
    });
  });
});
