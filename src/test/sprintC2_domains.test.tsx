import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DEFAULT_DOMAIN_ID, DEFAULT_WORKFLOW_STATES } from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';
import { Sidebar } from '../components/Sidebar';
import { DomainManagerModal } from '../components/DomainManagerModal';
import { SettingsModal } from '../components/SettingsModal';

describe('Sprint C2 — Domains (Solo Scoped Workspaces)', () => {
  beforeEach(() => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'Legacy issue one', status: 'todo' }),
        makeIssue({ id: 'ENG-2', number: 2, title: 'Legacy issue two', status: 'in_progress' }),
      ],
    });
  });

  it('migrates legacy data into default General (ENG) domain with shared labels', () => {
    expect(workspaceStore.domains).toHaveLength(1);
    const general = workspaceStore.domains[0];
    expect(general.id).toBe(DEFAULT_DOMAIN_ID);
    expect(general.name).toBe('General');
    expect(general.key).toBe('ENG');
    expect(general.isDefault).toBe(true);

    const issue = workspaceStore.issuesById.get('ENG-1');
    expect(issue?.domainId).toBe(DEFAULT_DOMAIN_ID);
    expect(issue?.identifier).toBe('ENG-1');

    // Legacy labels stay workspace-shared (domainId: null)
    for (const label of workspaceStore.labels) {
      expect(label.domainId ?? null).toBeNull();
    }
  });

  it('supports Domain CRUD, key validation, workflow state seeding, reorder, and setDefault', () => {
    // Rejects invalid key lengths / duplicates
    expect(workspaceStore.createDomain({ name: 'Bad', key: 'A' })).toBeNull();
    expect(workspaceStore.createDomain({ name: 'Dup', key: 'eng' })).toBeNull();

    const ops = workspaceStore.createDomain({
      name: 'Operations',
      key: 'ops',
      color: '#10B981',
      description: 'Solo ops & admin',
    });
    expect(ops).not.toBeNull();
    expect(ops!.key).toBe('OPS');

    // Seeds 6 domain-scoped workflow states
    const opsStates = workspaceStore.workflowStatesForDomain(ops!.id);
    expect(opsStates).toHaveLength(DEFAULT_WORKFLOW_STATES.length);
    expect(opsStates.every((s) => s.domainId === ops!.id)).toBe(true);

    // Reorder
    expect(workspaceStore.moveDomain(ops!.id, 'up')).toBe(true);
    expect(workspaceStore.orderedDomains[0].id).toBe(ops!.id);

    // Set default
    expect(workspaceStore.setDefaultDomain(ops!.id)).toBe(true);
    expect(workspaceStore.defaultDomainId).toBe(ops!.id);
    expect(workspaceStore.domainsById.get(DEFAULT_DOMAIN_ID)?.isDefault).toBeUndefined();
  });

  it('renames domain key with cascading identifier prefix update while preserving immutable id and aliases', () => {
    const ok = workspaceStore.updateDomain(DEFAULT_DOMAIN_ID, { key: 'CORE' });
    expect(ok).toBe(true);

    const issue = workspaceStore.issuesById.get('ENG-1');
    expect(issue).toBeDefined();
    expect(issue?.id).toBe('ENG-1');
    expect(issue?.identifier).toBe('CORE-1');
    expect(issue?.previousIdentifiers).toContain('ENG-1');

    // Resolves by both old alias and new identifier
    expect(workspaceStore.resolveIssueByKey('ENG-1')?.id).toBe('ENG-1');
    expect(workspaceStore.resolveIssueByKey('core-1')?.id).toBe('ENG-1');

    // Search matches old key and new identifier
    workspaceStore.setSearchQuery('ENG-1');
    expect(workspaceStore.filteredIssues.map((i) => i.id)).toContain('ENG-1');
    workspaceStore.setSearchQuery('CORE-1');
    expect(workspaceStore.filteredIssues.map((i) => i.id)).toContain('ENG-1');
    workspaceStore.setSearchQuery('');
  });

  it('enforces min-1 delete guard and supports Reassign & Delete with label promotion/move and Undo', () => {
    // Cannot delete sole domain
    expect(workspaceStore.deleteDomain(DEFAULT_DOMAIN_ID)).toBe(false);

    const home = workspaceStore.createDomain({ name: 'Home', key: 'HOME' })!;
    const homeGroup = workspaceStore.createLabelGroup('Room', 'issue', true, home.id)!;
    const homeLabel = workspaceStore.createLabel('Kitchen', '#F59E0B', 'issue', homeGroup.id, home.id)!;
    const homeProj = workspaceStore.createProject({ name: 'Renovation', domainId: home.id })!;
    const homeTodo = workspaceStore.categoryDefaultStatusIdForDomain(home.id, 'unstarted');
    const homeIssue = workspaceStore.createIssue({
      title: 'Fix sink',
      description: '',
      priority: 'medium',
      domainId: home.id,
      projectId: homeProj.id,
      status: homeTodo,
      labels: [homeLabel.id],
    });
    expect(homeIssue.identifier).toBe('HOME-1');

    // Promote label policy: reassigned into General, label & group become shared
    workspaceStore.setDefaultDomain(home.id);
    const deleted = workspaceStore.deleteDomain(home.id, {
      targetDomainId: DEFAULT_DOMAIN_ID,
      labelPolicy: 'promote',
    });
    expect(deleted).toBe(true);
    expect(workspaceStore.domainsById.has(home.id)).toBe(false);
    expect(workspaceStore.defaultDomainId).toBe(DEFAULT_DOMAIN_ID);

    const movedIssue = workspaceStore.issuesById.get(homeIssue.id)!;
    expect(movedIssue.domainId).toBe(DEFAULT_DOMAIN_ID);
    expect(movedIssue.previousIdentifiers).toContain('HOME-1');
    expect(movedIssue.labels).toContain(homeLabel.id);

    expect(workspaceStore.labelsById.get(homeLabel.id)?.domainId ?? null).toBeNull();
    expect(workspaceStore.labelGroupsById.get(homeGroup.id)?.domainId ?? null).toBeNull();

    // Undo restores domain, default, issue, and scoped label
    workspaceStore.undo();
    expect(workspaceStore.domainsById.has(home.id)).toBe(true);
    expect(workspaceStore.issuesById.get(homeIssue.id)?.domainId).toBe(home.id);
    expect(workspaceStore.issuesById.get(homeIssue.id)?.identifier).toBe('HOME-1');
  });

  it('supports move label policy when deleting a domain', () => {
    const design = workspaceStore.createDomain({ name: 'Design', key: 'DES' })!;
    const desLabel = workspaceStore.createLabel('Mockup', '#EC4899', 'issue', null, design.id)!;

    expect(
      workspaceStore.deleteDomain(design.id, {
        targetDomainId: DEFAULT_DOMAIN_ID,
        labelPolicy: 'move',
      })
    ).toBe(true);

    expect(workspaceStore.labelsById.get(desLabel.id)?.domainId).toBe(DEFAULT_DOMAIN_ID);
  });

  it('enforces label group domain consistency and isolates issue workflow states per domain', () => {
    const life = workspaceStore.createDomain({ name: 'Life', key: 'LIFE' })!;
    const grp = workspaceStore.createLabelGroup('Area', 'issue', true, life.id)!;
    // Creating a label in a scoped group inherits the group's domain even if null is passed
    const child = workspaceStore.createLabel('Health', '#22C55E', 'issue', grp.id, null)!;
    expect(child.domainId).toBe(life.id);

    // Updating group domain propagates to member labels
    workspaceStore.updateLabelGroup(grp.id, { domainId: null });
    expect(workspaceStore.labelsById.get(child.id)?.domainId ?? null).toBeNull();

    // Custom workflow state in LIFE is isolated from ENG defaults and min-1 checks
    const lifeCustom = workspaceStore.createWorkflowState({
      name: 'Waiting',
      category: 'started',
      domainId: life.id,
      color: '#F59E0B',
    })!;
    expect(lifeCustom.domainId).toBe(life.id);
    expect(workspaceStore.workflowStatesForDomain(DEFAULT_DOMAIN_ID).some((s) => s.id === lifeCustom.id)).toBe(false);
    expect(workspaceStore.setDefaultWorkflowState(lifeCustom.id)).toBe(true);
    // General domain still has its own default state
    expect(
      workspaceStore.workflowStatesForDomain(DEFAULT_DOMAIN_ID).some((s) => s.isDefault)
    ).toBe(true);
    // Deleting custom state in LIFE works without affecting ENG
    expect(workspaceStore.deleteWorkflowState(lifeCustom.id)).toBe(true);
    expect(workspaceStore.workflowStatesForDomain(DEFAULT_DOMAIN_ID).length).toBeGreaterThanOrEqual(
      DEFAULT_WORKFLOW_STATES.length
    );
  });

  it('moves issues and projects across domains with identifier re-prefixing, label sanitization, and single undo', () => {
    const ops = workspaceStore.createDomain({ name: 'Ops', key: 'OPS' })!;
    const engOnlyLabel = workspaceStore.createLabel('Backend', '#3B82F6', 'issue', null, DEFAULT_DOMAIN_ID)!;
    const sharedLabel = workspaceStore.createLabel('Urgent-Tag', '#EF4444', 'issue', null, null)!;

    const proj = workspaceStore.createProject({ name: 'Migration', domainId: DEFAULT_DOMAIN_ID })!;
    const issue = workspaceStore.createIssue({
      title: 'Rotate keys',
      description: '',
      priority: 'medium',
      domainId: DEFAULT_DOMAIN_ID,
      projectId: proj.id,
      status: 'in_progress',
      labels: [engOnlyLabel.id, sharedLabel.id],
    });
    const oldIdent = issue.identifier;

    // moveIssuesToDomain strips domain-only label, keeps shared label, maps status by category
    expect(workspaceStore.moveIssuesToDomain([issue.id], ops.id)).toBe(1);
    const moved = workspaceStore.issuesById.get(issue.id)!;
    expect(moved.domainId).toBe(ops.id);
    expect(moved.identifier).toBe('OPS-1');
    expect(moved.previousIdentifiers).toContain(oldIdent);
    expect(moved.statusCategory).toBe('started');
    expect(moved.labels).not.toContain(engOnlyLabel.id);
    expect(moved.labels).toContain(sharedLabel.id);

    // Undo restores in one step
    workspaceStore.undo();
    const restored = workspaceStore.issuesById.get(issue.id)!;
    expect(restored.domainId).toBe(DEFAULT_DOMAIN_ID);
    expect(restored.identifier).toBe(oldIdent);
    expect(restored.labels).toContain(engOnlyLabel.id);

    // moveProjectToDomain(includeIssues = true) moves both project and its issues with single undo
    expect(workspaceStore.moveProjectToDomain(proj.id, ops.id, true)).toBe(true);
    expect(workspaceStore.projectsById.get(proj.id)?.domainId).toBe(ops.id);
    expect(workspaceStore.issuesById.get(issue.id)?.domainId).toBe(ops.id);
    expect(workspaceStore.issuesById.get(issue.id)?.identifier).toBe('OPS-1');

    workspaceStore.undo();
    expect(workspaceStore.projectsById.get(proj.id)?.domainId).toBe(DEFAULT_DOMAIN_ID);
    expect(workspaceStore.issuesById.get(issue.id)?.domainId).toBe(DEFAULT_DOMAIN_ID);
  });

  it('groups cross-domain issues by canonical category and supports groupBy domain for issues and projects', () => {
    const ops = workspaceStore.createDomain({ name: 'Ops', key: 'OPS' })!;
    const opsTodo = workspaceStore.categoryDefaultStatusIdForDomain(ops.id, 'unstarted');
    const opsIssue = workspaceStore.createIssue({
      title: 'Ops ticket',
      description: '',
      priority: 'medium',
      projectId: null,
      domainId: ops.id,
      status: opsTodo,
    });
    workspaceStore.createProject({ name: 'Ops Runbook', domainId: ops.id });

    // Cross-domain groupBy status uses canonical category keys (status-cat:...)
    workspaceStore.setView('all', null);
    workspaceStore.viewConfigs.set(
      'all',
      makeDisplayConfig({ groupBy: 'status', showEmptyGroups: false })
    );
    expect(workspaceStore.visualOrderedIds).toContain(opsIssue.id);
    workspaceStore.collapsedGroups.add('status-cat:unstarted');
    expect(workspaceStore.visualOrderedIds).not.toContain(opsIssue.id);
    expect(workspaceStore.visualOrderedIds).toContain('ENG-2'); // in_progress (started)
    workspaceStore.collapsedGroups.clear();

    // groupBy domain for issues
    workspaceStore.viewConfigs.set(
      'all',
      makeDisplayConfig({ groupBy: 'domain', showEmptyGroups: false })
    );
    expect(workspaceStore.visualOrderedIds).toContain(opsIssue.id);
    workspaceStore.collapsedGroups.add(`domain:${ops.id}`);
    expect(workspaceStore.visualOrderedIds).not.toContain(opsIssue.id);
    expect(workspaceStore.visualOrderedIds).toContain('ENG-1');
    workspaceStore.collapsedGroups.clear();

    // groupBy domain for projects
    workspaceStore.setView('projects', null);
    workspaceStore.projectsDisplay = {
      ...workspaceStore.projectsDisplay,
      groupBy: 'domain',
      showEmptyGroups: false,
    };
    const projectDomainIds = workspaceStore.groupedProjects.map((g) => g.key);
    expect(projectDomainIds).toContain(`domain:${DEFAULT_DOMAIN_ID}`);
    expect(projectDomainIds).toContain(`domain:${ops.id}`);
  });

  it('preserves domainId when saving issue and project templates', () => {
    const ops = workspaceStore.createDomain({ name: 'Ops', key: 'OPS' })!;
    const proj = workspaceStore.createProject({ name: 'Infra', domainId: ops.id })!;
    const issue = workspaceStore.createIssue({
      title: 'Backup check',
      description: '',
      status: workspaceStore.categoryDefaultStatusIdForDomain(ops.id, 'unstarted'),
      priority: 'medium',
      domainId: ops.id,
      projectId: proj.id,
    });

    const itpl = workspaceStore.saveIssueAsTemplate(issue.id, 'Ops Check');
    const ptpl = workspaceStore.saveProjectAsTemplate(proj.id, 'Ops Infra');
    expect(itpl?.domainId).toBe(ops.id);
    expect(ptpl?.domainId).toBe(ops.id);
  });

  it('keeps single-domain Sidebar clean and shows Domains sections when multiple domains exist', () => {
    const { unmount } = render(<Sidebar actions={[]} />);
    expect(screen.queryByText('Domains')).not.toBeInTheDocument();
    unmount();

    workspaceStore.createDomain({ name: 'Personal', key: 'PERS' });
    render(<Sidebar actions={[]} />);
    expect(screen.getByText('Domains')).toBeInTheDocument();
    expect(screen.getByText('General')).toBeInTheDocument();
    expect(screen.getByText('Personal')).toBeInTheDocument();
  });

  it('renders Settings → Domains manager with create form and disabled delete for sole domain', () => {
    render(<DomainManagerModal embedded onClose={() => {}} />);
    expect(screen.getByText('General')).toBeInTheDocument();
    expect(screen.getByText('ENG')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Delete General/i })).toBeDisabled();

    // SettingsModal includes Domains tab first
    render(
      <SettingsModal
        onClose={() => {}}
        onExportBackup={() => {}}
        onTriggerImport={() => {}}
      />
    );
    expect(screen.getByRole('button', { name: 'Domains' })).toBeInTheDocument();
  });
});
