import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { parseNaturalDate } from '../utils/dateParser';
import { DEFAULT_PROJECT_ICON_POOL, getFallbackProjectIcon } from '../utils/projectIcons';
import { workspaceStore } from '../store/workspaceStore';
import { ProjectBadge } from '../components/ui/ProjectIconPicker';
import { CreateProjectModal } from '../components/CreateProjectModal';
import { DatePickerPopover } from '../components/ui/DatePicker';
import { ContextualPicker } from '../components/ContextualPicker';
import { resetWorkspaceStore } from './helpers';

describe('Text-to-date parser', () => {
  // Wed, 30 Dec 2026 at noon local time (5 days before Mon, 4 Jan, 2027)
  const FIXED_NOW = new Date(2026, 11, 30, 12, 0, 0, 0).getTime();

  it('parses "next mon" to Mon, 4 Jan, 2027 / in 5 days', () => {
    const res = parseNaturalDate('next mon', FIXED_NOW);
    expect(res).not.toBeNull();
    expect(res!.formatted).toBe('Mon, 4 Jan, 2027');
    expect(res!.relative).toBe('in 5 days');
    expect(res!.dateStr).toBe('2027-01-04');
  });

  it('parses relative keywords and durations', () => {
    expect(parseNaturalDate('today', FIXED_NOW)?.relative).toBe('today');
    expect(parseNaturalDate('tomorrow', FIXED_NOW)?.relative).toBe('tomorrow');
    expect(parseNaturalDate('yesterday', FIXED_NOW)?.relative).toBe('yesterday');
    expect(parseNaturalDate('in 5 days', FIXED_NOW)?.formatted).toBe('Mon, 4 Jan, 2027');
    expect(parseNaturalDate('+2w', FIXED_NOW)?.relative).toBe('in 14 days');
    expect(parseNaturalDate('eom', FIXED_NOW)?.dateStr).toBe('2026-12-31');
  });

  it('parses explicit date formats', () => {
    expect(parseNaturalDate('2027-01-04', FIXED_NOW)?.formatted).toBe('Mon, 4 Jan, 2027');
    expect(parseNaturalDate('Jan 4 2027', FIXED_NOW)?.dateStr).toBe('2027-01-04');
    expect(parseNaturalDate('4 Jan, 2027', FIXED_NOW)?.dateStr).toBe('2027-01-04');
    expect(parseNaturalDate('1/4/2027', FIXED_NOW)?.dateStr).toBe('2027-01-04');
  });

  it('returns null for unrecognized text', () => {
    expect(parseNaturalDate('foobar baz', FIXED_NOW)).toBeNull();
    expect(parseNaturalDate('   ', FIXED_NOW)).toBeNull();
  });
});

describe('Default randomized project icons (no color-only)', () => {
  beforeEach(() => {
    resetWorkspaceStore();
  });

  it('assigns a default icon from the pool when creating a project without one', () => {
    const project = workspaceStore.createProject({ name: 'Random Icon Test' });
    expect(project).not.toBeNull();
    expect(project!.icon).toBeTruthy();
    expect(DEFAULT_PROJECT_ICON_POOL).toContain(project!.icon);
  });

  it('prevents clearing a project icon to null / color-only', () => {
    const project = workspaceStore.createProject({ name: 'Non-empty Icon' })!;
    const initialIcon = project.icon;
    workspaceStore.updateProject(project.id, { icon: null });
    expect(workspaceStore.projectsById.get(project.id)?.icon).toBe(initialIcon);

    workspaceStore.updateProject(project.id, { icon: '   ' });
    expect(workspaceStore.projectsById.get(project.id)?.icon).toBe(initialIcon);
  });

  it('renders an SVG icon in ProjectBadge even when icon is null', () => {
    const { container } = render(
      <ProjectBadge color="#5E6AD2" icon={null} fallbackKey="legacy-project-1" size="sm" />
    );
    expect(container.querySelector('svg')).not.toBeNull();
    expect(getFallbackProjectIcon('legacy-project-1')).toBe(
      getFallbackProjectIcon('legacy-project-1')
    );
  });

  it('initializes CreateProjectModal with a visible icon badge', () => {
    render(<CreateProjectModal onClose={() => {}} />);
    const iconBtn = screen.getByRole('button', { name: 'Choose project icon and color' });
    expect(iconBtn.querySelector('svg')).not.toBeNull();
  });
});

describe('DatePickerPopover and ContextualPicker text-to-date', () => {
  beforeEach(() => {
    resetWorkspaceStore();
  });

  it('shows live-parsed preview in DatePickerPopover and commits on Enter', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const expected = parseNaturalDate('next mon')!;

    render(<DatePickerPopover onSelect={onSelect} onClose={onClose} />);
    const input = screen.getByLabelText('Choose date text');
    fireEvent.change(input, { target: { value: 'next mon' } });

    expect(screen.getByText(expected.formatted)).toBeInTheDocument();
    expect(screen.getByText(expected.relative)).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(expected.timestamp, expected.dateStr);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('selects an exact date from the calendar grid in DatePickerPopover', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(<DatePickerPopover onSelect={onSelect} onClose={onClose} />);
    const dayButtons = screen
      .getAllByRole('button')
      .filter((btn) => /^\d{1,2}$/.test(btn.textContent?.trim() ?? ''));
    expect(dayButtons.length).toBeGreaterThanOrEqual(28);
    fireEvent.click(dayButtons[14]);

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(typeof onSelect.mock.calls[0][0]).toBe('number');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('parses natural date and commits dueDate in ContextualPicker', () => {
    const issue = workspaceStore.createIssue({
      title: 'Test due date',
      description: '',
      status: workspaceStore.defaultIssueStatusId,
      priority: 'medium',
      projectId: null,
    });
    expect(issue).toBeDefined();
    const expected = parseNaturalDate('next mon')!;
    const onClose = vi.fn();

    render(
      <ContextualPicker
        mode="dueDate"
        targetLabel={issue.id}
        targetIds={[issue.id]}
        projectTargetId={null}
        onClose={onClose}
      />
    );

    const input = screen.getByPlaceholderText(/Try: 24h/i);
    fireEvent.change(input, { target: { value: 'next mon' } });

    expect(screen.getByText(expected.formatted)).toBeInTheDocument();
    expect(screen.getByText(expected.relative)).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(workspaceStore.issuesById.get(issue.id)?.dueDate).toBe(expected.timestamp);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports 24h natural date parsing and inline Custom... calendar drill-in', () => {
    const fixedNow = new Date(2026, 11, 30, 12, 0, 0, 0).getTime();
    expect(parseNaturalDate('24h', fixedNow)?.dateStr).toBe('2026-12-31');

    const issue = workspaceStore.createIssue({
      title: 'Inline due popover',
      description: '',
      status: workspaceStore.defaultIssueStatusId,
      priority: 'medium',
      projectId: null,
      dueDate: fixedNow,
    });

    render(
      <ContextualPicker
        mode="dueDate"
        targetLabel={issue.id}
        targetIds={[issue.id]}
        projectTargetId={null}
        anchor={{ top: 120, left: 400, right: 480, bottom: 142 }}
        onClose={() => {}}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.style.top).toBe('148px');
    expect(screen.getByText('Remove due date')).toBeInTheDocument();
    expect(screen.getByText('Custom...')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Custom...'));
    expect(screen.getByText('Pick exact date')).toBeInTheDocument();
  });

  it('renders grouped label rows with drill-in navigation in ContextualPicker', () => {
    const grp = workspaceStore.createLabelGroup('Context', 'issue', false)!;
    const lbl = workspaceStore.createLabel('Waiting', '#F59E0B', 'issue', grp.id)!;
    const issue = workspaceStore.createIssue({
      title: 'Grouped label test',
      description: '',
      status: workspaceStore.defaultIssueStatusId,
      priority: 'medium',
      projectId: null,
    });
    workspaceStore.toggleLabelOnIssues([issue.id], lbl.id);

    render(
      <ContextualPicker
        mode="labels"
        targetLabel={issue.id}
        targetIds={[issue.id]}
        projectTargetId={null}
        anchor={{ top: 100, left: 300, right: 380, bottom: 122 }}
        onClose={() => {}}
      />
    );

    expect(screen.getByText('Context')).toBeInTheDocument();
    expect(screen.getByText('Waiting')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Context'));
    expect(screen.getByRole('button', { name: 'Back to label groups' })).toBeInTheDocument();
    expect(screen.getByText('Waiting')).toBeInTheDocument();
  });
});
