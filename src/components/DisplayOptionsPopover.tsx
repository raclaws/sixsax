import { observer } from 'mobx-react-lite';
import { ArrowDown, ArrowUp, ChevronDown, Columns3, List, RotateCcw } from 'lucide-react';
import {
  ALL_PROJECT_VISIBLE_PROPERTIES,
  ALL_VISIBLE_PROPERTIES,
  PROJECT_SORT_BY_META,
  SORT_BY_META,
} from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import {
  GroupByMode,
  ProjectGroupByMode,
  ProjectSortByMode,
  SortByMode,
  SubIssueMode,
} from '../types/issue';
import { OverlayPopover } from './OverlayPopover';
import { CompactSelect } from './ui/SharedPrimitives';

interface DisplayOptionsPopoverProps {
  onClose: () => void;
  mode?: 'issues' | 'projects';
}

const ISSUE_GROUP_OPTIONS: { id: GroupByMode; label: string }[] = [
  { id: 'status', label: 'Status' },
  { id: 'priority', label: 'Priority' },
  { id: 'domain', label: 'Domain' },
  { id: 'project', label: 'Project' },
  { id: 'label', label: 'Label' },
  { id: 'none', label: 'No grouping' },
];

const PROJECT_GROUP_OPTIONS: { id: ProjectGroupByMode; label: string }[] = [
  { id: 'none', label: 'No grouping' },
  { id: 'status', label: 'Status' },
  { id: 'priority', label: 'Priority' },
  { id: 'domain', label: 'Domain' },
  { id: 'health', label: 'Health' },
  { id: 'labelGroup', label: 'Label group' },
];

const SUBISSUE_OPTIONS: { id: SubIssueMode; label: string }[] = [
  { id: 'nested', label: 'Nested' },
  { id: 'flat', label: 'Flat' },
  { id: 'hidden', label: 'Parent only' },
];

export const DisplayOptionsPopover = observer(function DisplayOptionsPopover({
  onClose,
  mode,
}: DisplayOptionsPopoverProps) {
  const effectiveMode =
    mode ?? (workspaceStore.activeView === 'projects' ? 'projects' : 'issues');
  const multiDomain = workspaceStore.domains.length > 1;

  if (effectiveMode === 'projects') {
    const pDisplay = workspaceStore.currentProjectDisplay;
    const pVisibleSet = new Set(pDisplay.visibleProperties);
    const projectLabelGroups = workspaceStore.projectLabelGroups;

    return (
      <OverlayPopover
        ariaLabel="Project display options"
        title="Display options"
        shortcutTokens={['⇧', 'V']}
        onClose={onClose}
        closeLabel="Close display options"
        widthClass="w-[376px]"
        footer={
          <>
            <button
              type="button"
              onClick={() => workspaceStore.resetProjectsDisplay()}
              className="h-6 px-2 rounded-[5px] text-[11px] text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 text-muted" />
              <span>Reset</span>
            </button>
            <span className="text-[11px] text-muted">Projects view</span>
          </>
        }
      >
        <div className="p-4 space-y-4 text-[12px]">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[7px] bg-[#131316] border border-white/[0.06]">
            <button
              type="button"
              onClick={() =>
                workspaceStore.updateProjectsDisplay({ layoutMode: 'list' })
              }
              className={`h-8 rounded-[5px] inline-flex items-center justify-center gap-1.5 font-medium cursor-pointer transition-colors ${
                pDisplay.layoutMode === 'list'
                  ? 'bg-white/[0.09] text-zinc-100'
                  : 'text-muted hover:text-zinc-300'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() =>
                workspaceStore.updateProjectsDisplay({ layoutMode: 'board' })
              }
              className={`h-8 rounded-[5px] inline-flex items-center justify-center gap-1.5 font-medium cursor-pointer transition-colors ${
                pDisplay.layoutMode === 'board'
                  ? 'bg-white/[0.09] text-zinc-100'
                  : 'text-muted hover:text-zinc-300'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-zinc-400">Grouping</span>
              <div className="relative inline-flex items-center">
                <select
                  aria-label="Group projects by"
                  value={pDisplay.groupBy}
                  onChange={(e) => {
                    const nextGroup = e.target.value as ProjectGroupByMode;
                    workspaceStore.updateProjectsDisplay({
                      groupBy: nextGroup,
                      groupByLabelGroupId:
                        nextGroup === 'labelGroup'
                          ? pDisplay.groupByLabelGroupId ??
                            projectLabelGroups[0]?.id ??
                            null
                          : pDisplay.groupByLabelGroupId,
                    });
                  }}
                  className="appearance-none h-7 pl-2.5 pr-7 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.08] text-[12px] text-zinc-200 focus:outline-none cursor-pointer transition-colors"
                >
                  {PROJECT_GROUP_OPTIONS.filter((g) => g.id !== 'domain' || multiDomain).map((g) => (
                    <option key={g.id} value={g.id} className="bg-[#1C1C21] text-zinc-200">
                      {g.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-muted pointer-events-none absolute right-2" />
              </div>
            </div>

            {pDisplay.groupBy === 'labelGroup' && projectLabelGroups.length > 0 && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-zinc-400">Label group</span>
                <CompactSelect
                  ariaLabel="Project label group"
                  value={pDisplay.groupByLabelGroupId ?? projectLabelGroups[0].id}
                  onChange={(val) =>
                    workspaceStore.updateProjectsDisplay({
                      groupByLabelGroupId: val,
                    })
                  }
                  options={projectLabelGroups.map((g) => ({
                    value: g.id,
                    label: g.name,
                  }))}
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="text-zinc-400">Ordering</span>
              <div className="flex items-center gap-1.5">
                <CompactSelect
                  ariaLabel="Order projects by"
                  value={pDisplay.sortBy}
                  onChange={(val) =>
                    workspaceStore.updateProjectsDisplay({
                      sortBy: val,
                    })
                  }
                  options={(Object.keys(PROJECT_SORT_BY_META) as ProjectSortByMode[]).map(
                    (s) => ({
                      value: s,
                      label: PROJECT_SORT_BY_META[s],
                    })
                  )}
                />

                <button
                  type="button"
                  disabled={pDisplay.sortBy === 'manual'}
                  title={
                    pDisplay.sortBy === 'manual'
                      ? 'Direction disabled in Manual order'
                      : `Sort ${pDisplay.sortDirection === 'asc' ? 'ascending' : 'descending'}`
                  }
                  onClick={() =>
                    workspaceStore.updateProjectsDisplay({
                      sortDirection:
                        pDisplay.sortDirection === 'asc' ? 'desc' : 'asc',
                    })
                  }
                  className="w-7 h-7 rounded-[6px] bg-[#131316] border border-white/[0.08] flex items-center justify-center text-zinc-300 hover:bg-white/[0.06] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                >
                  {pDisplay.sortDirection === 'asc' ? (
                    <ArrowUp className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
            <label className="flex items-center justify-between cursor-pointer select-none">
              <span className="text-zinc-300">Show archived projects</span>
              <input
                type="checkbox"
                checked={pDisplay.showArchived}
                onChange={(e) =>
                  workspaceStore.updateProjectsDisplay({
                    showArchived: e.target.checked,
                  })
                }
                className="rounded border-white/20 bg-transparent accent-[#5E6AD2]"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer select-none">
              <span className="text-zinc-300">Show empty groups</span>
              <input
                type="checkbox"
                checked={pDisplay.showEmptyGroups}
                onChange={(e) =>
                  workspaceStore.updateProjectsDisplay({
                    showEmptyGroups: e.target.checked,
                  })
                }
                className="rounded border-white/20 bg-transparent accent-[#5E6AD2]"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-white/[0.06] space-y-2">
            <div className="text-[11px] font-medium text-muted">
              Display properties
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_PROJECT_VISIBLE_PROPERTIES.map((prop) => {
                const active = pVisibleSet.has(prop.id);
                return (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => workspaceStore.toggleProjectVisibleProperty(prop.id)}
                    className={`h-6 px-2.5 rounded-[5px] border text-[11px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-white/[0.09] border-white/20 text-zinc-100'
                        : 'bg-transparent border-white/[0.06] text-muted hover:text-zinc-300'
                    }`}
                  >
                    {prop.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </OverlayPopover>
    );
  }

  const display = workspaceStore.currentDisplay;
  const visibleSet = workspaceStore.visiblePropertiesSet;
  const subIssueMode = workspaceStore.subIssueMode;
  const rowDensity = workspaceStore.rowDensity;

  return (
    <OverlayPopover
      ariaLabel="Display options"
      title="Display options"
      shortcutTokens={['⇧', 'V']}
      onClose={onClose}
      closeLabel="Close display options"
      widthClass="w-[376px]"
      footer={
        <>
          <button
            type="button"
            onClick={() => workspaceStore.resetDisplayConfig()}
            className="h-6 px-2 rounded-[5px] text-[11px] text-zinc-300 hover:text-zinc-100 hover:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3 text-muted" />
            <span>Reset</span>
          </button>
          <span className="text-[11px] text-muted">Applies to this view</span>
        </>
      }
    >
      <div className="p-4 space-y-4 text-[12px]">
        {/* Layout Mode */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[7px] bg-[#131316] border border-white/[0.06]">
          <button
            type="button"
            onClick={() => workspaceStore.updateDisplayConfig({ layoutMode: 'list' })}
            className={`h-8 rounded-[5px] inline-flex items-center justify-center gap-1.5 font-medium cursor-pointer transition-colors ${
              display.layoutMode === 'list'
                ? 'bg-white/[0.09] text-zinc-100'
                : 'text-muted hover:text-zinc-300'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List</span>
          </button>
          <button
            type="button"
            onClick={() => workspaceStore.updateDisplayConfig({ layoutMode: 'board' })}
            className={`h-8 rounded-[5px] inline-flex items-center justify-center gap-1.5 font-medium cursor-pointer transition-colors ${
              display.layoutMode === 'board'
                ? 'bg-white/[0.09] text-zinc-100'
                : 'text-muted hover:text-zinc-300'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>Board</span>
          </button>
        </div>

        {/* Grouping, Sub-issues, Ordering & Density */}
        <div className="space-y-2.5">
          {display.layoutMode === 'list' && (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="text-zinc-400">Grouping</span>
                <CompactSelect
                  ariaLabel="Group issues by"
                  value={display.groupBy}
                  onChange={(val) =>
                    workspaceStore.updateDisplayConfig({
                      groupBy: val,
                    })
                  }
                  options={ISSUE_GROUP_OPTIONS.filter((g) => g.id !== 'domain' || multiDomain).map((g) => ({
                    value: g.id,
                    label: g.label,
                  }))}
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-zinc-400">Sub-issues</span>
                <div className="inline-flex items-center p-0.5 rounded-[6px] bg-[#131316] border border-white/[0.08]">
                  {SUBISSUE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        workspaceStore.updateDisplayConfig({ subIssueMode: opt.id })
                      }
                      className={`h-6 px-2 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        subIssueMode === opt.id
                          ? 'bg-white/[0.1] text-zinc-100'
                          : 'text-muted hover:text-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-400">Ordering</span>
            <div className="flex items-center gap-1.5">
              <CompactSelect
                ariaLabel="Order issues by"
                value={display.sortBy}
                onChange={(val) =>
                  workspaceStore.updateDisplayConfig({
                    sortBy: val,
                  })
                }
                options={(Object.keys(SORT_BY_META) as SortByMode[]).map((s) => ({
                  value: s,
                  label: SORT_BY_META[s],
                }))}
              />

              <button
                type="button"
                disabled={display.sortBy === 'manual'}
                title={
                  display.sortBy === 'manual'
                    ? 'Direction disabled in Manual order'
                    : `Sort ${display.sortDirection === 'asc' ? 'ascending' : 'descending'}`
                }
                onClick={() =>
                  workspaceStore.updateDisplayConfig({
                    sortDirection:
                      display.sortDirection === 'asc' ? 'desc' : 'asc',
                  })
                }
                className="w-7 h-7 rounded-[6px] bg-[#131316] border border-white/[0.08] flex items-center justify-center text-zinc-300 hover:bg-white/[0.06] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
              >
                {display.sortDirection === 'asc' ? (
                  <ArrowUp className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {display.layoutMode === 'list' && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-zinc-400">Row density</span>
              <div className="inline-flex items-center p-0.5 rounded-[6px] bg-[#131316] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => workspaceStore.setRowDensity('comfortable')}
                  className={`h-6 px-2.5 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    rowDensity === 'comfortable'
                      ? 'bg-white/[0.1] text-zinc-100'
                      : 'text-muted hover:text-zinc-300'
                  }`}
                >
                  Comfortable
                </button>
                <button
                  type="button"
                  onClick={() => workspaceStore.setRowDensity('compact')}
                  className={`h-6 px-2.5 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    rowDensity === 'compact'
                      ? 'bg-white/[0.1] text-zinc-100'
                      : 'text-muted hover:text-zinc-300'
                  }`}
                >
                  Compact
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Toggles */}
        <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
          <label className="flex items-center justify-between cursor-pointer select-none">
            <span className="text-zinc-300">Show completed issues</span>
            <input
              type="checkbox"
              checked={display.showCompleted}
              onChange={(e) =>
                workspaceStore.updateDisplayConfig({
                  showCompleted: e.target.checked,
                })
              }
              className="rounded border-white/20 bg-transparent accent-[#5E6AD2]"
            />
          </label>

          {workspaceStore.activeView !== 'triage' && (
            <label className="flex items-center justify-between cursor-pointer select-none">
              <span className="text-zinc-300">Show triage issues</span>
              <input
                type="checkbox"
                checked={display.showTriage ?? true}
                onChange={(e) =>
                  workspaceStore.updateDisplayConfig({
                    showTriage: e.target.checked,
                  })
                }
                className="rounded border-white/20 bg-transparent accent-[#5E6AD2]"
              />
            </label>
          )}

          <label className="flex items-center justify-between cursor-pointer select-none">
            <span className="text-zinc-300">Show empty groups</span>
            <input
              type="checkbox"
              checked={display.showEmptyGroups}
              onChange={(e) =>
                workspaceStore.updateDisplayConfig({
                  showEmptyGroups: e.target.checked,
                })
              }
              className="rounded border-white/20 bg-transparent accent-[#5E6AD2]"
            />
          </label>
        </div>

        {/* Visible Properties */}
        <div className="pt-3 border-t border-white/[0.06] space-y-2">
          <div className="text-[11px] font-medium text-muted">
            Display properties
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_VISIBLE_PROPERTIES.map((prop) => {
              const active = visibleSet.has(prop.id);
              return (
                <button
                  key={prop.id}
                  type="button"
                  onClick={() => workspaceStore.toggleVisibleProperty(prop.id)}
                  className={`h-6 px-2.5 rounded-[5px] border text-[11px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/[0.09] border-white/20 text-zinc-100'
                      : 'bg-transparent border-white/[0.06] text-muted hover:text-zinc-300'
                  }`}
                >
                  {prop.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </OverlayPopover>
  );
});
