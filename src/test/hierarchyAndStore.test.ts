import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildHierarchicalBucket,
  workspaceStore,
} from '../store/workspaceStore';
import { makeDisplayConfig, makeIssue, resetWorkspaceStore } from './helpers';

describe('Hierarchy engine & WorkspaceStore core logic', () => {
  beforeEach(() => {
    resetWorkspaceStore({
      activeView: 'all',
      viewConfigs: {
        all: makeDisplayConfig({ groupBy: 'none', subIssueMode: 'nested' }),
      },
    });
  });

  describe('buildHierarchicalBucket', () => {
    it('nests children under their parent, collapses/expands, and caps visual depth at 2 levels', () => {
      resetWorkspaceStore({
        issues: [
          makeIssue({ id: 'ENG-1', number: 1, sortOrder: 1000 }),
          makeIssue({ id: 'ENG-2', number: 2, parentId: 'ENG-1', sortOrder: 2000 }),
          makeIssue({ id: 'ENG-3', number: 3, parentId: 'ENG-2', sortOrder: 3000 }),
          makeIssue({ id: 'ENG-4', number: 4, parentId: 'ENG-3', sortOrder: 4000 }),
        ],
        activeView: 'all',
        viewConfigs: {
          all: makeDisplayConfig({ groupBy: 'none', subIssueMode: 'nested' }),
        },
      });

      // Collapsed by default when expandedParentIds is empty
      const collapsed = buildHierarchicalBucket(
        workspaceStore.filteredIssues,
        'nested',
        new Set()
      );
      expect(collapsed.map((i) => [i.issue.id, i.hasVisibleChildren, i.isCollapsed])).toEqual([
        ['ENG-1', true, true],
      ]);

      // When ancestors are expanded, children appear and cap visual depth at 2 levels
      const items = buildHierarchicalBucket(
        workspaceStore.filteredIssues,
        'nested',
        new Set(['ENG-1', 'ENG-2', 'ENG-3'])
      );
      expect(items.map((i) => [i.issue.id, i.depth, i.hasVisibleChildren])).toEqual([
        ['ENG-1', 0, true],
        ['ENG-2', 1, true],
        ['ENG-3', 2, true],
        ['ENG-4', 2, false],
      ]);
    });

    it('supports flat and hidden (parent-only) sub-issue modes', () => {
      resetWorkspaceStore({
        issues: [
          makeIssue({ id: 'ENG-1', number: 1, sortOrder: 1000 }),
          makeIssue({ id: 'ENG-2', number: 2, parentId: 'ENG-1', sortOrder: 2000 }),
        ],
        activeView: 'all',
        viewConfigs: {
          all: makeDisplayConfig({ groupBy: 'none' }),
        },
      });

      const flat = buildHierarchicalBucket(
        workspaceStore.filteredIssues,
        'flat',
        new Set()
      );
      expect(flat.map((i) => [i.issue.id, i.depth])).toEqual([
        ['ENG-1', 0],
        ['ENG-2', 0],
      ]);

      const hidden = buildHierarchicalBucket(
        workspaceStore.filteredIssues,
        'hidden',
        new Set()
      );
      expect(hidden.map((i) => i.issue.id)).toEqual(['ENG-1']);
    });

    it('promotes child with promotedParentId when parent is absent from bucket', () => {
      resetWorkspaceStore({
        issues: [
          makeIssue({ id: 'ENG-1', number: 1, status: 'backlog' }),
          makeIssue({
            id: 'ENG-2',
            number: 2,
            status: 'in_progress',
            parentId: 'ENG-1',
          }),
        ],
        activeView: 'active',
        viewConfigs: {
          active: makeDisplayConfig({ groupBy: 'none', subIssueMode: 'nested' }),
        },
      });

      const items = buildHierarchicalBucket(
        workspaceStore.filteredIssues,
        'nested',
        new Set()
      );
      expect(items).toHaveLength(1);
      expect(items[0].issue.id).toBe('ENG-2');
      expect(items[0].depth).toBe(0);
      expect(items[0].promotedParentId).toBe('ENG-1');
    });
  });

  describe('Parent linking, cycle guard, deletion cleanup, and undo', () => {
    beforeEach(() => {
      resetWorkspaceStore({
        issues: [
          makeIssue({ id: 'ENG-1', number: 1, sortOrder: 1000 }),
          makeIssue({ id: 'ENG-2', number: 2, parentId: 'ENG-1', sortOrder: 2000 }),
          makeIssue({ id: 'ENG-3', number: 3, parentId: 'ENG-2', sortOrder: 3000 }),
          makeIssue({ id: 'ENG-4', number: 4, sortOrder: 4000 }),
        ],
        activeView: 'all',
        viewConfigs: {
          all: makeDisplayConfig({ groupBy: 'none', subIssueMode: 'nested' }),
        },
      });
    });

    it('prevents self-parenting and ancestor-to-descendant cycles', () => {
      expect(workspaceStore.canSetParent('ENG-1', 'ENG-1')).toBe(false);
      expect(workspaceStore.canSetParent('ENG-1', 'ENG-2')).toBe(false);
      expect(workspaceStore.canSetParent('ENG-1', 'ENG-3')).toBe(false);
      expect(workspaceStore.canSetParent('ENG-4', 'ENG-3')).toBe(true);

      workspaceStore.setParentIssue(['ENG-1'], 'ENG-3');
      expect(workspaceStore.issuesById.get('ENG-1')?.parentId).toBeNull();
    });

    it('links parent, expands collapsed parent, detaches, and restores via Z undo', () => {
      workspaceStore.setParentExpanded('ENG-1', false);
      expect(workspaceStore.expandedParentIds.has('ENG-1')).toBe(false);

      workspaceStore.setParentIssue(['ENG-4'], 'ENG-1');
      expect(workspaceStore.issuesById.get('ENG-4')?.parentId).toBe('ENG-1');
      expect(workspaceStore.expandedParentIds.has('ENG-1')).toBe(true);

      expect(workspaceStore.undo()).toBe(true);
      expect(workspaceStore.issuesById.get('ENG-4')?.parentId).toBeNull();
    });

    it('detaches children when a parent issue is deleted and restores hierarchy on undo', () => {
      workspaceStore.deleteIssues(['ENG-1']);
      expect(workspaceStore.issuesById.has('ENG-1')).toBe(false);
      expect(workspaceStore.issuesById.get('ENG-2')?.parentId).toBeNull();

      workspaceStore.undo();
      expect(workspaceStore.issuesById.has('ENG-1')).toBe(true);
      expect(workspaceStore.issuesById.get('ENG-2')?.parentId).toBe('ENG-1');
    });
  });

  describe('Scoped reordering & tokenized filters', () => {
    it('reorders nested siblings within their parent without detaching or crossing sibling scope', () => {
      resetWorkspaceStore({
        issues: [
          makeIssue({ id: 'ENG-1', number: 1, sortOrder: 1000 }),
          makeIssue({ id: 'ENG-2', number: 2, parentId: 'ENG-1', sortOrder: 1000 }),
          makeIssue({ id: 'ENG-3', number: 3, parentId: 'ENG-1', sortOrder: 2000 }),
          makeIssue({ id: 'ENG-4', number: 4, sortOrder: 5000 }),
        ],
        activeView: 'all',
        viewConfigs: {
          all: makeDisplayConfig({ groupBy: 'none', subIssueMode: 'nested' }),
        },
      });

      workspaceStore.setParentExpanded('ENG-1', true);
      workspaceStore.reorderIssues(['ENG-3'], 'ENG-2', 'before');
      expect(workspaceStore.visualOrderedIds).toEqual([
        'ENG-1',
        'ENG-3',
        'ENG-2',
        'ENG-4',
      ]);
      expect(workspaceStore.issuesById.get('ENG-3')?.parentId).toBe('ENG-1');

      // Reordering a child onto an unrelated root is ignored cleanly
      workspaceStore.reorderIssues(['ENG-3'], 'ENG-4', 'after');
      expect(workspaceStore.visualOrderedIds).toEqual([
        'ENG-1',
        'ENG-3',
        'ENG-2',
        'ENG-4',
      ]);
    });

    it('applies is / is_not filter rules, search query, and showCompleted toggle', () => {
      resetWorkspaceStore({
        issues: [
          makeIssue({
            id: 'ENG-1',
            number: 1,
            title: 'Virtualizer latency spike',
            status: 'in_progress',
            priority: 'urgent',
          }),
          makeIssue({
            id: 'ENG-2',
            number: 2,
            title: 'Sidebar alignment',
            status: 'done',
            priority: 'low',
          }),
          makeIssue({
            id: 'ENG-3',
            number: 3,
            title: 'IndexedDB flush',
            status: 'todo',
            priority: 'urgent',
          }),
        ],
        activeView: 'all',
        viewConfigs: {
          all: makeDisplayConfig({ groupBy: 'none', showCompleted: false }),
        },
      });

      expect(workspaceStore.filteredIssues.map((i) => i.id)).toEqual([
        'ENG-1',
        'ENG-3',
      ]);

      workspaceStore.addFilterRule({
        field: 'priority',
        operator: 'is',
        value: 'urgent',
      });
      workspaceStore.addFilterRule({
        field: 'status',
        operator: 'is_not',
        value: 'todo',
      });
      expect(workspaceStore.filteredIssues.map((i) => i.id)).toEqual(['ENG-1']);

      workspaceStore.clearFilters();
      workspaceStore.setSearchQuery('indexeddb');
      expect(workspaceStore.filteredIssues.map((i) => i.id)).toEqual(['ENG-3']);
    });
  });
});
