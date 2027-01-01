import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import { formatTargetLabel } from '../actions/registry';
import { IssueModel, workspaceStore } from '../store/workspaceStore';
import { ActionContext, ActionDef, Project } from '../types/issue';
import { KbdTokens, StatusIcon } from './Icons';

interface CommandPaletteProps {
  actions: ActionDef[];
  context: ActionContext;
  onClose: () => void;
}

type PaletteItem =
  | { kind: 'action'; action: ActionDef }
  | { kind: 'project'; project: Project }
  | { kind: 'issue'; issue: IssueModel };

export function CommandPalette({
  actions,
  context,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const availableActions = useMemo(() => {
    return actions.filter((a) => {
      if (a.id === 'command:palette') return false;
      if (a.isAvailable && !a.isAvailable(context)) return false;
      return true;
    });
  }, [actions, context]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const matchedActions = availableActions
      .filter((a) => {
        if (!q) return true;
        if (a.label.toLowerCase().includes(q)) return true;
        if (a.category.toLowerCase().includes(q)) return true;
        return a.keywords?.some((kw) => kw.includes(q)) ?? false;
      })
      .sort((a, b) => (a.requiresTarget ? 0 : 1) - (b.requiresTarget ? 0 : 1));

    const result: PaletteItem[] = matchedActions.map((action) => ({
      kind: 'action',
      action,
    }));

    if (q.length >= 1) {
      for (const project of workspaceStore.projects) {
        if (project.name.toLowerCase().includes(q)) {
          result.push({ kind: 'project', project });
        }
      }
    }

    if (q.length >= 2) {
      let count = 0;
      for (const issue of workspaceStore.allIssuesSorted) {
        if (
          issue.id.toLowerCase().includes(q) ||
          issue.identifier.toLowerCase().includes(q) ||
          issue.previousIdentifiers.some((alias) => alias.toLowerCase().includes(q)) ||
          issue.title.toLowerCase().includes(q)
        ) {
          result.push({ kind: 'issue', issue });
          count++;
          if (count >= 8) break;
        }
      }
    }

    return result;
  }, [availableActions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const runItem = (item: PaletteItem) => {
    onClose();
    if (item.kind === 'action') {
      item.action.execute(context);
    } else if (item.kind === 'project') {
      workspaceStore.setView('project', item.project.id);
    } else {
      workspaceStore.openIssueDetail(item.issue.id);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }

    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'n')) {
      e.preventDefault();
      if (items.length > 0) setActiveIndex((prev) => (prev + 1) % items.length);
      return;
    }

    if (e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'p')) {
      e.preventDefault();
      if (items.length > 0) {
        setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const item = items[activeIndex];
      if (item) runItem(item);
    }
  };

  const targetContextLabel =
    context.targetIds.length > 0 ? formatTargetLabel(context) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Command menu"
        className="w-full max-w-[560px] mx-4 rounded-[10px] bg-[#151821] border border-white/[0.11] cadence-overlay cadence-overlay-in overflow-hidden"
      >
        {targetContextLabel ? (
          <div className="px-4 pt-2.5 flex items-center justify-between text-[11px] text-muted">
            <span>Context: {targetContextLabel}</span>
            <span className="font-mono">⌘K</span>
          </div>
        ) : null}

        <div className="px-4 py-3 flex items-center gap-2.5 border-b border-white/[0.07]">
          <Search className="w-4 h-4 text-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a command, project, or issue ID..."
            className="w-full bg-transparent text-[14px] text-zinc-100 placeholder:text-muted focus:outline-none"
          />
        </div>

        <div className="py-1.5 max-h-[360px] overflow-y-auto">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-muted">
              No commands or issues match "{query}"
            </div>
          ) : (
            items.map((item, idx) => {
              const isHighlighted = idx === activeIndex;
              const prevKind = idx > 0 ? items[idx - 1].kind : null;
              const showSectionHeader =
                prevKind !== item.kind &&
                (item.kind === 'project' || item.kind === 'issue');

              if (item.kind === 'action') {
                const { action } = item;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => runItem(item)}
                    className={`w-full px-4 h-9 flex items-center justify-between gap-3 text-[13px] cursor-pointer transition-colors ${
                      isHighlighted
                        ? 'bg-white/[0.08] text-zinc-100'
                        : 'text-zinc-300 hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="text-[11px] text-muted w-[76px] text-left shrink-0">
                        {action.category}
                      </span>
                      <span className="truncate">{action.label}</span>
                    </span>
                    <KbdTokens tokens={action.shortcutDisplay} />
                  </button>
                );
              }

              if (item.kind === 'project') {
                return (
                  <div key={`proj-${item.project.id}`}>
                    {showSectionHeader && (
                      <div className="mt-1.5 pt-1.5 pb-1 px-4 border-t border-white/[0.06] text-[10px] font-medium text-muted">
                        Projects
                      </div>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => runItem(item)}
                      className={`w-full px-4 h-9 flex items-center justify-between gap-3 text-[13px] cursor-pointer transition-colors ${
                        isHighlighted
                          ? 'bg-white/[0.08] text-zinc-100'
                          : 'text-zinc-300 hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="text-[11px] text-muted w-[76px] text-left shrink-0">
                          Project
                        </span>
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: item.project.color }}
                        />
                        <span className="truncate">Open {item.project.name}</span>
                      </span>
                    </button>
                  </div>
                );
              }

              const { issue } = item;
              return (
                <div key={`issue-${issue.id}`}>
                  {showSectionHeader && (
                    <div className="mt-1.5 pt-1.5 pb-1 px-4 border-t border-white/[0.06] text-[10px] font-medium text-muted">
                      Issues
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => runItem(item)}
                    className={`w-full px-4 h-9 flex items-center justify-between gap-3 text-[13px] cursor-pointer transition-colors ${
                      isHighlighted
                        ? 'bg-white/[0.08] text-zinc-100'
                        : 'text-zinc-300 hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <StatusIcon
                        status={issue.status}
                        startedProgress={workspaceStore.getStartedProgress(issue.status)}
                        className="w-3.5 h-3.5 shrink-0"
                      />
                      <span className="font-mono text-[11px] text-muted shrink-0 tabular-nums">
                        {issue.identifier}
                      </span>
                      <span className="truncate">{issue.title}</span>
                    </span>
                    {isHighlighted && (
                      <CornerDownLeft className="w-3.5 h-3.5 text-muted shrink-0" />
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
