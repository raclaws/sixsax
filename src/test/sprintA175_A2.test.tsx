import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { runInAction } from 'mobx';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { SearchablePicker } from '../components/SearchablePicker';
import {
  DEFAULT_ISSUE_TEMPLATES,
  DEFAULT_PROJECT_TEMPLATES,
  DEFAULT_PROJECTS,
} from '../data/seed';
import { mergeWorkspaceSnapshots } from '../store/syncEngine';
import { workspaceStore } from '../store/workspaceStore';
import { IssueTemplate, Project, ProjectTemplate } from '../types/issue';
import { makeIssue, resetWorkspaceStore } from './helpers';

function resetTemplateState() {
  runInAction(() => {
    workspaceStore.isTemplateManagerOpen = false;
    workspaceStore.templateManagerTab = 'issue';
    workspaceStore.quickCreateTemplateId = null;
    workspaceStore.createProjectTemplateId = null;
    workspaceStore.issueTemplates = DEFAULT_ISSUE_TEMPLATES.map((t) => ({
      ...t,
      labels: [...t.labels],
      subIssues: t.subIssues.map((s) => ({ ...s })),
    }));
    workspaceStore.projectTemplates = DEFAULT_PROJECT_TEMPLATES.map((t) => ({
      ...t,
      labels: [...t.labels],
      milestones: t.milestones.map((m) => ({ ...m })),
      starterIssues: t.starterIssues.map((s) => ({ ...s })),
    }));
  });
}

describe('Sprint A1.75 (Interaction Foundations) & Sprint A2 (Issue & Project Templates)', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return 720;
      },
    });
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'Parent task', status: 'todo' }),
        makeIssue({
          id: 'ENG-2',
          number: 2,
          title: 'Child task A',
          status: 'todo',
          parentId: 'ENG-1',
        }),
      ],
      projects: [
        {
          ...DEFAULT_PROJECTS[0],
          id: 'proj-tpl-src',
          name: 'Launch Blueprint',
          milestones: [
            { id: 'ms-alpha', title: 'Alpha', targetDate: null, completed: false },
            { id: 'ms-ga', title: 'GA', targetDate: null, completed: false },
          ],
        },
      ],
      activeView: 'active',
    });
    resetTemplateState();
  });

  it('SearchablePicker filters items, selects with ArrowDown+Enter, and stops Escape propagation', () => {
    let parentEscaped = false;
    let selectedId: string | null = null;
    let closed = false;

    render(
      <div onKeyDown={(e) => { if (e.key === 'Escape') parentEscaped = true; }}>
        <SearchablePicker
          ariaLabel="Test picker"
          placeholder="Search items..."
          items={[
            { id: 'alpha', label: 'Alpha option' },
            { id: 'beta', label: 'Beta option' },
            { id: 'gamma', label: 'Gamma option' },
          ]}
          onSelect={(item) => {
            selectedId = item.id;
          }}
          onClose={() => {
            closed = true;
          }}
        />
      </div>
    );

    const input = screen.getByPlaceholderText('Search items...');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(selectedId).toBe('beta');
    expect(closed).toBe(true);

    closed = false;
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(closed).toBe(true);
    expect(parentEscaped).toBe(false);
  });

  it('QuickCreateModal & CreateProjectModal support context-aware Alt+key and bare dialog shortcuts', () => {
    render(<App />);

    // Open QuickCreateModal
    act(() => {
      workspaceStore.setQuickCreateOpen(true);
    });
    const issueDialog = screen.getByRole('dialog', { name: 'New issue' });
    const titleInput = within(issueDialog).getByPlaceholderText('Issue title');

    // Alt+S works while typing inside title input
    fireEvent.keyDown(titleInput, { key: 's', altKey: true });
    expect(screen.getByRole('listbox', { name: 'Select issue status' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByPlaceholderText('Search status...'), { key: 'Escape' });
    // Modal stays open after Escape inside nested picker
    expect(screen.getByRole('dialog', { name: 'New issue' })).toBeInTheDocument();

    // Alt+T opens template picker while typing
    fireEvent.keyDown(titleInput, { key: 't', altKey: true });
    expect(screen.getByRole('listbox', { name: 'Select issue template' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByPlaceholderText('Search templates...'), { key: 'Escape' });

    // Bare 'p' works when focus is on non-editable element inside dialog
    const priorityBtn = within(issueDialog).getByRole('button', { name: /Priority:/i });
    fireEvent.keyDown(priorityBtn, { key: 'p' });
    expect(screen.getByRole('listbox', { name: 'Select issue priority' })).toBeInTheDocument();

    act(() => {
      workspaceStore.setQuickCreateOpen(false);
      workspaceStore.setCreateProjectOpen(true);
    });
    const projDialog = screen.getByRole('dialog', { name: 'New project' });
    const projInput = within(projDialog).getByPlaceholderText('Project name');

    fireEvent.keyDown(projInput, { key: 't', altKey: true });
    expect(screen.getByRole('listbox', { name: 'Select project template' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByPlaceholderText('Search templates...'), { key: 'Escape' });

    const projStatusBtn = within(projDialog).getByRole('button', { name: 'Project status' });
    fireEvent.keyDown(projStatusBtn, { key: 'l' });
    expect(screen.getByRole('dialog', { name: 'Select project labels' })).toBeInTheDocument();
  });

  it('Right-click boundary suppresses native menu on app chrome, allows native menu in inputs, and keeps custom menu on rows', () => {
    render(<App />);

    // Sidebar chrome right-click is prevented
    const sidebarNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    const sidebarEv = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    sidebarNav.dispatchEvent(sidebarEv);
    expect(sidebarEv.defaultPrevented).toBe(true);
    expect(workspaceStore.contextMenu).toBeNull();

    // Search input right-click stays native (not prevented)
    const searchInput = screen.getByRole('textbox', { name: 'Search issues' });
    const inputEv = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    searchInput.dispatchEvent(inputEv);
    expect(inputEv.defaultPrevented).toBe(false);

    // Issue row right-click opens custom context menu with "Save as template"
    const row = screen.getByText('Parent task').closest('[role="option"]');
    expect(row).not.toBeNull();
    fireEvent.contextMenu(row!);
    const menu = screen.getByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Save as template' })).toBeInTheDocument();
  });

  it('TemplatesManagerModal creates, duplicates, deletes templates and launches Use template flow', () => {
    render(<App />);

    // Visible Sidebar button opens Templates Manager
    fireEvent.click(screen.getByRole('button', { name: /Templates/i }));
    const dialog = screen.getByRole('dialog', { name: 'Manage templates' });

    // Create a new issue template
    fireEvent.click(within(dialog).getByRole('button', { name: 'New issue template' }));
    fireEvent.change(within(dialog).getByPlaceholderText('e.g. Bug report'), {
      target: { value: 'Release Checklist' },
    });
    fireEvent.change(within(dialog).getByPlaceholderText('Add sub-issue title...'), {
      target: { value: 'Tag git release' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Add$/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save template' }));

    const created = workspaceStore.issueTemplates.find((t) => t.name === 'Release Checklist');
    expect(created).toBeDefined();
    expect(created?.subIssues.map((s) => s.title)).toEqual(['Tag git release']);

    // Duplicate it
    fireEvent.click(within(dialog).getByRole('button', { name: 'Duplicate Release Checklist' }));
    expect(
      workspaceStore.issueTemplates.some((t) => t.name === 'Release Checklist (Copy)')
    ).toBe(true);

    // Delete duplicate
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete Release Checklist (Copy)' })
    );
    expect(
      workspaceStore.issueTemplates.some((t) => t.name === 'Release Checklist (Copy)')
    ).toBe(false);

    // Switch to Project templates tab & launch Use template
    fireEvent.click(within(dialog).getByRole('tab', { name: /Project templates/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use template' }));
    expect(workspaceStore.isTemplateManagerOpen).toBe(false);
    expect(screen.getByRole('dialog', { name: 'New project' })).toBeInTheDocument();
  });

  it('Save as template captures issue sub-issues and project milestones + starter issues mapped by milestone index', () => {
    // Issue with child sub-issue (ENG-1 -> ENG-2)
    const issueTpl = workspaceStore.saveIssueAsTemplate('ENG-1', 'Saved Parent');
    expect(issueTpl).not.toBeNull();
    expect(issueTpl?.subIssues.map((s) => s.title)).toEqual(['Child task A']);

    // Project with 2 milestones and starter issues linked to each
    workspaceStore.createIssue({
      title: 'Alpha spec',
      description: '',
      status: 'todo',
      priority: 'high',
      projectId: 'proj-tpl-src',
      milestoneId: 'ms-alpha',
    });
    workspaceStore.createIssue({
      title: 'GA blog post',
      description: '',
      status: 'todo',
      priority: 'medium',
      projectId: 'proj-tpl-src',
      milestoneId: 'ms-ga',
    });

    const projTpl = workspaceStore.saveProjectAsTemplate('proj-tpl-src', 'Saved Launch');
    expect(projTpl).not.toBeNull();
    expect(projTpl?.milestones.map((m) => m.title)).toEqual(['Alpha', 'GA']);
    expect(projTpl?.starterIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ title: 'Alpha spec', milestoneIndex: 0 }),
        expect.objectContaining({ title: 'GA blog post', milestoneIndex: 1 }),
      ])
    );
  });

  it('Instantiating templates creates child sub-issues in QuickCreateModal and milestones + linked starter issues in CreateProjectModal', () => {
    const issueTpl = workspaceStore.upsertIssueTemplate({
      name: 'QA Template',
      titlePrefix: '[QA] ',
      description: 'Verify flows',
      status: 'todo',
      priority: 'high',
      projectId: null,
      labels: [],
      estimate: 2,
      subIssues: [
        { id: 's1', title: 'Smoke test desktop' },
        { id: 's2', title: 'Smoke test mobile' },
      ],
    });

    const projTpl = workspaceStore.upsertProjectTemplate({
      name: 'Rollout Template',
      color: '#5E6AD2',
      description: 'Standard rollout',
      overview: '## Overview',
      status: 'planned',
      priority: 'high',
      labels: [],
      milestones: [
        { id: 'm1', title: 'Phase 1' },
        { id: 'm2', title: 'Phase 2' },
      ],
      starterIssues: [
        { id: 'st1', title: 'Ship Phase 1', milestoneIndex: 0 },
        { id: 'st2', title: 'Review Phase 2', milestoneIndex: 1 },
      ],
    });

    render(<App />);

    // Issue template instantiation
    act(() => {
      workspaceStore.openQuickCreateWithTemplate(issueTpl.id);
    });
    const issueDialog = screen.getByRole('dialog', { name: 'New issue' });
    const titleInput = within(issueDialog).getByPlaceholderText('Issue title');
    fireEvent.change(titleInput, { target: { value: '[QA] Checkout regression' } });
    fireEvent.click(within(issueDialog).getByRole('button', { name: /Create issue/i }));

    const parent = workspaceStore.allIssuesSorted.find(
      (i) => i.title === '[QA] Checkout regression'
    );
    expect(parent).toBeDefined();
    expect(parent?.subIssues.map((s) => s.title).sort()).toEqual([
      'Smoke test desktop',
      'Smoke test mobile',
    ]);

    // Project template instantiation
    act(() => {
      workspaceStore.openCreateProjectWithTemplate(projTpl.id);
    });
    const projDialog = screen.getByRole('dialog', { name: 'New project' });
    fireEvent.change(within(projDialog).getByPlaceholderText('Project name'), {
      target: { value: 'Q3 Rollout' },
    });
    fireEvent.click(within(projDialog).getByRole('button', { name: /Create project/i }));

    const proj = Array.from(workspaceStore.projectsById.values()).find(
      (p) => p.name === 'Q3 Rollout'
    );
    expect(proj).toBeDefined();
    expect(proj?.milestones.map((m) => m.title)).toEqual(['Phase 1', 'Phase 2']);
    const phase1Id = proj!.milestones[0].id;
    const phase2Id = proj!.milestones[1].id;
    const starter1 = workspaceStore.allIssuesSorted.find((i) => i.title === 'Ship Phase 1');
    const starter2 = workspaceStore.allIssuesSorted.find((i) => i.title === 'Review Phase 2');
    expect(starter1?.projectId).toBe(proj!.id);
    expect(starter1?.milestoneId).toBe(phase1Id);
    expect(starter2?.projectId).toBe(proj!.id);
    expect(starter2?.milestoneId).toBe(phase2Id);
  });

  it('exportWorkspaceJson & mergeWorkspaceSnapshots preserve and merge templates by last-write-wins updatedAt', () => {
    const exported = workspaceStore.exportWorkspaceJson();
    expect(exported.issueTemplates?.length).toBeGreaterThan(0);
    expect(exported.projectTemplates?.length).toBeGreaterThan(0);

    const localIssueTpl: IssueTemplate = {
      id: 'itpl_shared',
      name: 'Old Name',
      description: 'v1',
      status: 'todo',
      priority: 'low',
      projectId: null,
      labels: [],
      estimate: null,
      subIssues: [],
      updatedAt: 1000,
    };
    const remoteIssueTpl: IssueTemplate = {
      ...localIssueTpl,
      name: 'Newer Remote Name',
      updatedAt: 2000,
    };
    const remoteProjTpl: ProjectTemplate = {
      id: 'ptpl_remote_only',
      name: 'Remote Only Project',
      color: '#10B981',
      description: '',
      overview: '',
      status: 'planned',
      priority: 'medium',
      labels: [],
      milestones: [],
      starterIssues: [],
      updatedAt: 1500,
    };

    const merged = mergeWorkspaceSnapshots(
      { ...exported, issueTemplates: [localIssueTpl], projectTemplates: [] },
      { ...exported, issueTemplates: [remoteIssueTpl], projectTemplates: [remoteProjTpl] }
    );

    expect(merged.merged.issueTemplates?.find((t) => t.id === 'itpl_shared')?.name).toBe(
      'Newer Remote Name'
    );
    expect(merged.merged.projectTemplates?.find((t) => t.id === 'ptpl_remote_only')?.name).toBe(
      'Remote Only Project'
    );
  });

  it('Triage D opens Decline confirmation dialog, Add New Escape uses 2-step blur-to-dialog, macOS Option+key works via e.code, and right-clicking chrome closes open ContextMenu', () => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-9', number: 9, title: 'Triage item', status: 'triage' }),
      ],
      activeView: 'triage',
    });
    resetTemplateState();

    render(<App />);

    // 1. D in Triage opens DeclineTriageModal instead of immediately deleting/removing the issue
    act(() => {
      fireEvent.keyDown(window, { key: 'd' });
    });
    const declineDialog = screen.getByRole('dialog', { name: 'Decline from triage' });
    expect(workspaceStore.issuesById.get('ENG-9')?.status).toBe('triage');

    // Cancel keeps it in Triage
    fireEvent.click(within(declineDialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Decline from triage' })).not.toBeInTheDocument();
    expect(workspaceStore.issuesById.get('ENG-9')?.status).toBe('triage');

    // Confirm with optional reason moves to Canceled and records note
    act(() => {
      fireEvent.keyDown(window, { key: 'd' });
    });
    const declineDialog2 = screen.getByRole('dialog', { name: 'Decline from triage' });
    fireEvent.change(
      within(declineDialog2).getByPlaceholderText('Optional note or reason for declining...'),
      { target: { value: 'Out of scope' } }
    );
    fireEvent.click(within(declineDialog2).getByRole('button', { name: 'Decline' }));
    expect(workspaceStore.issuesById.get('ENG-9')?.statusCategory).toBe('canceled');
    expect(
      workspaceStore.issuesById.get('ENG-9')?.notes.some((n) => n.body.includes('Out of scope'))
    ).toBe(true);

    // 2. QuickCreateModal 2-step Escape: Esc in title blurs to dialog, keeps modal open; bare shortcut works; 2nd Esc closes
    act(() => {
      workspaceStore.setQuickCreateOpen(true);
    });
    const issueDialog = screen.getByRole('dialog', { name: 'New issue' });
    const titleInput = within(issueDialog).getByPlaceholderText('Issue title');
    expect(document.activeElement).toBe(titleInput);

    // macOS Option+S (e.key === 'ß', e.code === 'KeyS') works while typing
    fireEvent.keyDown(titleInput, { key: 'ß', code: 'KeyS', altKey: true });
    expect(screen.getByRole('listbox', { name: 'Select issue status' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByPlaceholderText('Search status...'), { key: 'Escape' });
    expect(document.activeElement).toBe(issueDialog);

    // Refocus title input, press Esc once -> blurs to dialog, stays open
    titleInput.focus();
    fireEvent.keyDown(titleInput, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'New issue' })).toBeInTheDocument();
    expect(document.activeElement).toBe(issueDialog);

    // Bare 'd' with Shift opens More (Due date / Estimate) while focused on dialog
    fireEvent.keyDown(issueDialog, { key: 'D', code: 'KeyD', shiftKey: true });
    expect(screen.getByRole('dialog', { name: 'More issue properties' })).toBeInTheDocument();
    fireEvent.keyDown(issueDialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'More issue properties' })).not.toBeInTheDocument();

    // 2nd Escape on dialog itself closes QuickCreateModal
    fireEvent.keyDown(issueDialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'New issue' })).not.toBeInTheDocument();

    // 3. Right-clicking blank sidebar chrome closes an already-open ContextMenu
    act(() => {
      workspaceStore.setView('all');
      workspaceStore.openContextMenu({ kind: 'issue', x: 100, y: 100, issueId: 'ENG-9' });
    });
    expect(screen.getByRole('menu')).toBeInTheDocument();
    const sidebarNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    fireEvent.contextMenu(sidebarNav);
    expect(workspaceStore.contextMenu).toBeNull();
  });
});
