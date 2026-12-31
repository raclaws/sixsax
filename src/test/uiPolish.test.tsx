import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectIconColorPopover } from '../components/ui/ProjectIconPicker';
import { CompactSelect } from '../components/ui/SharedPrimitives';
import { StatusManagerModal } from '../components/StatusManagerModal';
import { workspaceStore } from '../store/workspaceStore';
import { resetWorkspaceStore } from './helpers';

describe('UI Polish Pass (v1.3p)', () => {
  beforeEach(() => {
    resetWorkspaceStore();
  });

  it('auto-varies started category pie progress and updates on reorder', () => {
    // Non-started states return undefined so they keep fixed glyphs
    const backlog = workspaceStore.workflowStatesByCategory('backlog')[0];
    const done = workspaceStore.workflowStatesByCategory('completed')[0];
    expect(workspaceStore.getStartedProgress(backlog.id)).toBeUndefined();
    expect(workspaceStore.getStartedProgress(done.id)).toBeUndefined();

    // Ensure exactly 1 started state -> 0.5
    let started = workspaceStore.workflowStatesByCategory('started');
    while (started.length > 1) {
      workspaceStore.deleteWorkflowState(started[started.length - 1].id);
      started = workspaceStore.workflowStatesByCategory('started');
    }
    expect(workspaceStore.getStartedProgress(started[0].id)).toBeCloseTo(0.5, 4);

    // Add 4 more started states -> 5 total spread evenly from 0.16 to 0.84
    for (let i = 1; i <= 4; i++) {
      workspaceStore.createWorkflowState({
        name: `Stage ${i}`,
        category: 'started',
        color: '#EAB308',
      });
    }
    const five = workspaceStore.workflowStatesByCategory('started');
    expect(five).toHaveLength(5);
    expect(workspaceStore.getStartedProgress(five[0].id)).toBeCloseTo(0.16, 2);
    expect(workspaceStore.getStartedProgress(five[1].id)).toBeCloseTo(0.33, 2);
    expect(workspaceStore.getStartedProgress(five[2].id)).toBeCloseTo(0.5, 2);
    expect(workspaceStore.getStartedProgress(five[3].id)).toBeCloseTo(0.67, 2);
    expect(workspaceStore.getStartedProgress(five[4].id)).toBeCloseTo(0.84, 2);

    // Moving the last stage up swaps its wedge angle automatically
    const movedId = five[4].id;
    workspaceStore.moveWorkflowState(movedId, -1);
    expect(workspaceStore.getStartedProgress(movedId)).toBeCloseTo(0.67, 2);
  });

  it('supports Icons/Emojis tabs and HEX input in ProjectIconColorPopover', () => {
    const onChangeColor = vi.fn();
    const onChangeIcon = vi.fn();
    const onClose = vi.fn();

    render(
      <ProjectIconColorPopover
        color="#5E6AD2"
        icon={null}
        onChangeColor={onChangeColor}
        onChangeIcon={onChangeIcon}
        onClose={onClose}
      />
    );

    const hexInput = screen.getByLabelText(/hex/i) as HTMLInputElement;
    fireEvent.change(hexInput, { target: { value: '#22C55E' } });
    expect(onChangeColor).toHaveBeenCalledWith('#22C55E');

    fireEvent.click(screen.getByRole('button', { name: /emojis/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Emoji 🚀' }));
    expect(onChangeIcon).toHaveBeenCalledWith('🚀');
  });

  it('opens compact color pill popover when clicking a status icon in StatusManagerModal', () => {
    render(<StatusManagerModal onClose={vi.fn()} />);
    const inProgress = workspaceStore.workflowStates.find(
      (s) => s.category === 'started'
    )!;

    fireEvent.click(
      screen.getByRole('button', { name: `Change color for ${inProgress.name}` })
    );

    const popover = screen.getByRole('dialog', {
      name: `Color picker for ${inProgress.name}`,
    });
    expect(popover).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Set color #22C55E' }));
    const updated = workspaceStore.workflowStates.find((s) => s.id === inProgress.id)!;
    expect(updated.color).toBe('#22C55E');
  });

  it('opens listbox and updates selection in CompactSelect', () => {
    const onChange = vi.fn();
    render(
      <CompactSelect
        ariaLabel="Group issues by"
        value="status"
        onChange={onChange}
        options={[
          { value: 'status', label: 'Status' },
          { value: 'priority', label: 'Priority' },
        ]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Group issues by' }));
    expect(screen.getByRole('listbox', { name: 'Group issues by' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Priority' }));
    expect(onChange).toHaveBeenCalledWith('priority');
  });
});
