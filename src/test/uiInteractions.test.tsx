import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildActionRegistry } from '../actions/registry';
import { ContextualPicker } from '../components/ContextualPicker';
import { DisplayOptionsPopover } from '../components/DisplayOptionsPopover';
import { IssueDetailPane } from '../components/IssueDetailPane';
import { RichTextBody } from '../components/RichTextBody';
import { Sidebar } from '../components/Sidebar';
import { useKeyboardEngine } from '../hooks/useKeyboardEngine';
import { workspaceStore } from '../store/workspaceStore';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';

function KeyboardHarness() {
  const actions = buildActionRegistry({
    setView: (v) => workspaceStore.setView(v),
    setGroupBy: (g) => workspaceStore.setGroupBy(g),
    toggleLayoutMode: () => workspaceStore.toggleLayoutMode(),
    openPicker: (m, pid = null) => workspaceStore.openPicker(m, pid),
    openQuickCreate: () => workspaceStore.setQuickCreateOpen(true),
    openCreateProject: () => workspaceStore.setCreateProjectOpen(true),
    openLabelManager: (s) => workspaceStore.setLabelManagerOpen(true, s),
    openStatusManager: () => workspaceStore.setStatusManagerOpen(true),
    openFilter: () => workspaceStore.setFilterOpen(true),
    openDisplayOptions: () => workspaceStore.setDisplayOptionsOpen(true),
    openSaveView: () => workspaceStore.setSaveViewOpen(true),
    toggleCommandPalette: () => workspaceStore.toggleCommandPalette(),
    openShortcutHelp: () => workspaceStore.setShortcutHelpOpen(true),
    moveCursor: (d) => workspaceStore.moveCursor(d),
    extendSelection: (d) => workspaceStore.extendSelection(d),
    toggleSelectActive: () => workspaceStore.toggleSelectActive(),
    selectAllVisible: () => workspaceStore.selectAllVisible(),
    clearSelection: () => workspaceStore.clearSelection(),
    nudgeIssues: (d, e) => workspaceStore.nudgeActiveIssues(d, e),
    openActiveIssue: () => {},
    openActiveProject: () => {},
    closeIssueDetail: () => workspaceStore.closeIssueDetail(),
    renameTargetIssue: () => {},
    renameTargetProject: () => {},
    setProjectTab: (tab) => workspaceStore.setProjectTab(tab),
    toggleProjectDetailsSidebar: () => workspaceStore.toggleProjectDetailsSidebar(),
    focusDescription: () => {},
    addSubIssue: () => {},
    expandOrCollapseSubIssues: (dir) => {
      const id = workspaceStore.activeIssueId;
      if (!id) return;
      workspaceStore.setParentExpanded(id, dir === 'expand');
    },
    copyIssueId: () => {},
    copyIssueBranch: () => {},
    copyIssueUrl: () => {},
    deleteTargets: () => {},
    clearDueDate: () => {},
    acceptTriage: () => {},
    declineTriage: () => {},
    toggleFocus: () => {},
    undo: () => workspaceStore.undo(),
    focusSearch: () => {},
    toggleSidebar: () => workspaceStore.toggleSidebar(),
    toggleRowDensity: () => workspaceStore.toggleRowDensity(),
    openSyncModal: () => workspaceStore.setSyncModalOpen(true),
    exportBackup: () => {},
    triggerImportBackup: () => {},
    clearWorkspace: () => {},
    restoreSeedData: () => {},
  });

  useKeyboardEngine({
    actions,
    context: workspaceStore.actionContext,
    onEscapeOverlay: () => workspaceStore.closeTopOverlay(),
    onEscapeDetail: () => workspaceStore.closeIssueDetail(),
  });

  return <Sidebar actions={actions} onExportBackup={() => {}} onTriggerImport={() => {}} />;
}

describe('Key UI interactions & ergonomics', () => {
  beforeEach(() => {
    resetWorkspaceStore({
      issues: [
        makeIssue({ id: 'ENG-1', number: 1, title: 'Root issue', sortOrder: 1000 }),
        makeIssue({
          id: 'ENG-2',
          number: 2,
          title: 'Child issue',
          parentId: 'ENG-1',
          sortOrder: 2000,
        }),
        makeIssue({ id: 'ENG-3', number: 3, title: 'Unlinked issue', sortOrder: 3000 }),
      ],
      activeView: 'all',
      viewConfigs: {
        all: makeDisplayConfig({ groupBy: 'none', subIssueMode: 'nested' }),
      },
    });
  });

  describe('RichTextBody pure JSX rendering', () => {
    it('renders inline code, bold, italic, bullets, links, and checklists safely without raw HTML injection', () => {
      const onToggleChecklist = vi.fn();
      const { container } = render(
        <RichTextBody
          text={[
            'Check `AES-GCM` with **strong** and *italic* prose <script>alert(1)</script>',
            '- First bullet with https://example.com/docs.',
            '- [ ] Ship unit suite',
          ].join('\n')}
          onToggleChecklist={onToggleChecklist}
        />
      );

      expect(container.querySelector('script')).toBeNull();
      expect(screen.getByText('AES-GCM').tagName).toBe('CODE');
      expect(screen.getByText('strong').tagName).toBe('STRONG');
      expect(screen.getByText('italic').tagName).toBe('EM');
      expect(screen.getByText('<script>alert(1)</script>', { exact: false })).toBeInTheDocument();

      const link = screen.getByRole('link', { name: 'https://example.com/docs' });
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');

      const checkbox = screen.getByRole('checkbox', { name: 'Ship unit suite' });
      fireEvent.click(checkbox);
      expect(onToggleChecklist).toHaveBeenCalledWith(2);
    });
  });

  describe('ContextualPicker parent mode', () => {
    it('filters candidates, excludes cycle-creating descendants, and supports detach', () => {
      const onClose = vi.fn();
      render(
        <ContextualPicker
          mode="parent"
          targetLabel="ENG-1"
          targetIds={['ENG-1']}
          projectTargetId={null}
          onClose={onClose}
        />
      );

      // ENG-1 (self) and ENG-2 (child) must be excluded to prevent cycles; ENG-3 is eligible
      expect(screen.queryByText('Root issue')).not.toBeInTheDocument();
      expect(screen.queryByText('Child issue')).not.toBeInTheDocument();
      expect(screen.getByText('Unlinked issue')).toBeInTheDocument();

      fireEvent.click(screen.getByText('Unlinked issue'));
      expect(workspaceStore.issuesById.get('ENG-1')?.parentId).toBe('ENG-3');
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('DisplayOptionsPopover & IssueDetailPane', () => {
    it('switches sub-issue mode and row density in DisplayOptionsPopover', () => {
      render(<DisplayOptionsPopover onClose={vi.fn()} />);

      fireEvent.click(screen.getByRole('button', { name: 'Parent only' }));
      expect(workspaceStore.subIssueMode).toBe('hidden');

      fireEvent.click(screen.getByRole('button', { name: 'Compact' }));
      expect(workspaceStore.rowDensity).toBe('compact');
      expect(window.localStorage.getItem('cadence_row_density')).toBe('compact');
    });

    it('morphs copy button icon feedback for 1.2s on IssueDetailPane', () => {
      vi.useFakeTimers();
      try {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText },
          configurable: true,
        });

        const issue = workspaceStore.issuesById.get('ENG-1')!;
        render(
          <IssueDetailPane issue={issue} positionIndex={0} totalInView={3} />
        );

        const copyBtn = screen.getByRole('button', { name: 'Copy issue ID' });
        fireEvent.click(copyBtn);
        expect(writeText).toHaveBeenCalledWith('ENG-1');
        expect(copyBtn.className).toContain('text-emerald-400');

        act(() => {
          vi.advanceTimersByTime(1250);
        });
        expect(copyBtn.className).not.toContain('text-emerald-400');
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('Sidebar collapse & keyboard engine', () => {
    it('toggles sidebar rail via ⌘\\ and persists to localStorage, plus handles ←/→ collapse', () => {
      render(<KeyboardHarness />);

      expect(screen.getByText('Workspace')).toBeInTheDocument();

      fireEvent.keyDown(window, { key: '\\', code: 'Backslash', metaKey: true });
      expect(workspaceStore.sidebarCollapsed).toBe(true);
      expect(window.localStorage.getItem('cadence_sidebar_collapsed')).toBe('true');
      expect(screen.queryByText('Workspace')).not.toBeInTheDocument();

      // Focus ENG-1 and expand/collapse with ArrowRight / ArrowLeft
      act(() => {
        workspaceStore.focusIssue('ENG-1');
      });
      expect(workspaceStore.expandedParentIds.has('ENG-1')).toBe(false);
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(workspaceStore.expandedParentIds.has('ENG-1')).toBe(true);

      fireEvent.keyDown(window, { key: 'ArrowLeft' });
      expect(workspaceStore.expandedParentIds.has('ENG-1')).toBe(false);
    });
  });
});
