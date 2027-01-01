import { useEffect, useMemo, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { ArrowLeft, Calendar, Check, ChevronRight, Flag } from 'lucide-react';
import {
  PRIORITY_META,
  PROJECT_HEALTH_META,
} from '../data/seed';
import { workspaceStore } from '../store/workspaceStore';
import {
  FilterField,
  FilterOperator,
  IssuePriority,
  ProjectFilterField,
  ProjectHealth,
} from '../types/issue';
import {
  PriorityIcon,
  ProjectHealthIcon,
  ProjectStatusIcon,
  StatusIcon,
} from './Icons';
import { OverlayPopover } from './OverlayPopover';
import { ProjectBadge } from './ui/ProjectIconPicker';

interface FilterBuilderPopoverProps {
  onClose: () => void;
  mode?: 'issues' | 'projects';
}

interface FilterValueOption {
  field: string;
  fieldLabel: string;
  value: string;
  label: string;
  icon: React.ReactNode;
}

const ISSUE_FIELD_DEFS: { field: FilterField; label: string }[] = [
  { field: 'status', label: 'Status' },
  { field: 'priority', label: 'Priority' },
  { field: 'domain', label: 'Domain' },
  { field: 'project', label: 'Project' },
  { field: 'label', label: 'Label' },
  { field: 'dueDate', label: 'Due date' },
];

const PROJECT_FIELD_DEFS: { field: ProjectFilterField; label: string }[] = [
  { field: 'status', label: 'Status' },
  { field: 'priority', label: 'Priority' },
  { field: 'domain', label: 'Domain' },
  { field: 'health', label: 'Health' },
  { field: 'label', label: 'Label' },
  { field: 'targetDate', label: 'Target date' },
  { field: 'milestones', label: 'Milestones' },
  { field: 'archived', label: 'Archived' },
];

export const FilterBuilderPopover = observer(function FilterBuilderPopover({
  onClose,
  mode,
}: FilterBuilderPopoverProps) {
  const effectiveMode =
    mode ?? (workspaceStore.activeView === 'projects' ? 'projects' : 'issues');
  const isProjects = effectiveMode === 'projects';

  const multiDomain = workspaceStore.domains.length > 1;
  const fieldDefs = (isProjects ? PROJECT_FIELD_DEFS : ISSUE_FIELD_DEFS).filter(
    (f) => f.field !== 'domain' || multiDomain
  );

  const [selectedField, setSelectedField] = useState<string | null>(null);
  const [operator, setOperator] = useState<FilterOperator>('is');
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelectedField(null);
    setQuery('');
  }, [effectiveMode]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [selectedField]);

  const allValues = useMemo<FilterValueOption[]>(() => {
    const list: FilterValueOption[] = [];

    if (isProjects) {
      for (const s of workspaceStore.orderedProjectStatuses) {
        list.push({
          field: 'status',
          fieldLabel: 'Status',
          value: s.id,
          label: s.name,
          icon: (
            <ProjectStatusIcon
              status={s.id}
              category={s.category}
              color={s.color}
              className="w-3.5 h-3.5 shrink-0"
            />
          ),
        });
      }

      if (multiDomain) {
        for (const d of workspaceStore.orderedDomains) {
          list.push({
            field: 'domain',
            fieldLabel: 'Domain',
            value: d.id,
            label: `${d.name} (${d.key})`,
            icon: <ProjectBadge color={d.color} icon={d.icon} fallbackKey={d.id} size="xs" />,
          });
        }
      }

      for (const p of Object.keys(PRIORITY_META) as IssuePriority[]) {
        list.push({
          field: 'priority',
          fieldLabel: 'Priority',
          value: p,
          label: PRIORITY_META[p].label,
          icon: <PriorityIcon priority={p} className="w-3.5 h-3.5 shrink-0" />,
        });
      }

      list.push({
        field: 'health',
        fieldLabel: 'Health',
        value: 'none',
        label: 'No update',
        icon: <ProjectHealthIcon health={null} className="w-3.5 h-3.5 shrink-0" />,
      });
      for (const h of ['on_track', 'at_risk', 'off_track'] as ProjectHealth[]) {
        list.push({
          field: 'health',
          fieldLabel: 'Health',
          value: h,
          label: PROJECT_HEALTH_META[h].label,
          icon: <ProjectHealthIcon health={h} className="w-3.5 h-3.5 shrink-0" />,
        });
      }

      list.push({
        field: 'label',
        fieldLabel: 'Label',
        value: 'none',
        label: 'No label',
        icon: (
          <span className="w-2.5 h-2.5 rounded-[2px] border border-dashed border-zinc-600 shrink-0" />
        ),
      });
      for (const lbl of workspaceStore.projectLabels) {
        const grp = lbl.groupId
          ? workspaceStore.labelGroupsById.get(lbl.groupId)
          : null;
        list.push({
          field: 'label',
          fieldLabel: 'Label',
          value: lbl.id,
          label: grp ? `${grp.name} / ${lbl.name}` : lbl.name,
          icon: (
            <span
              className="w-2.5 h-2.5 rounded-[2px] shrink-0"
              style={{ backgroundColor: lbl.color }}
            />
          ),
        });
      }

      for (const dp of [
        { value: 'overdue', label: 'Overdue' },
        { value: 'has_date', label: 'Has target date' },
        { value: 'no_date', label: 'No target date' },
      ]) {
        list.push({
          field: 'targetDate',
          fieldLabel: 'Target date',
          value: dp.value,
          label: dp.label,
          icon: <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />,
        });
      }

      for (const mp of [
        { value: 'has_milestones', label: 'Has milestones' },
        { value: 'has_active', label: 'Has active milestone' },
        { value: 'no_milestones', label: 'No milestones' },
      ]) {
        list.push({
          field: 'milestones',
          fieldLabel: 'Milestones',
          value: mp.value,
          label: mp.label,
          icon: <Flag className="w-3.5 h-3.5 text-zinc-400 shrink-0" />,
        });
      }

      for (const ap of [
        { value: 'false', label: 'Active' },
        { value: 'true', label: 'Archived' },
      ]) {
        list.push({
          field: 'archived',
          fieldLabel: 'Archived',
          value: ap.value,
          label: ap.label,
          icon: (
            <span className="w-2 h-2 rounded-full bg-zinc-400 shrink-0" />
          ),
        });
      }

      return list;
    }

    for (const s of workspaceStore.orderedWorkflowStates) {
      list.push({
        field: 'status',
        fieldLabel: 'Status',
        value: s.id,
        label: s.name,
        icon: (
          <StatusIcon
            status={s.id}
            category={s.category}
            color={s.color}
            startedProgress={workspaceStore.getStartedProgress(s.id)}
            className="w-3.5 h-3.5 shrink-0"
          />
        ),
      });
    }

    for (const p of Object.keys(PRIORITY_META) as IssuePriority[]) {
      list.push({
        field: 'priority',
        fieldLabel: 'Priority',
        value: p,
        label: PRIORITY_META[p].label,
        icon: <PriorityIcon priority={p} className="w-3.5 h-3.5 shrink-0" />,
      });
    }

    if (multiDomain) {
      for (const d of workspaceStore.orderedDomains) {
        list.push({
          field: 'domain',
          fieldLabel: 'Domain',
          value: d.id,
          label: `${d.name} (${d.key})`,
          icon: <ProjectBadge color={d.color} icon={d.icon} fallbackKey={d.id} size="xs" />,
        });
      }
    }

    list.push({
      field: 'project',
      fieldLabel: 'Project',
      value: 'none',
      label: 'No project',
      icon: (
        <span className="w-2.5 h-2.5 rounded-[2px] border border-dashed border-zinc-600 shrink-0" />
      ),
    });
    for (const proj of workspaceStore.projects) {
      list.push({
        field: 'project',
        fieldLabel: 'Project',
        value: proj.id,
        label: proj.name,
        icon: (
          <span
            className="w-2.5 h-2.5 rounded-[2px] shrink-0"
            style={{ backgroundColor: proj.color }}
          />
        ),
      });
    }

    list.push({
      field: 'label',
      fieldLabel: 'Label',
      value: 'none',
      label: 'No label',
      icon: (
        <span className="w-2.5 h-2.5 rounded-[2px] border border-dashed border-zinc-600 shrink-0" />
      ),
    });
    for (const lbl of workspaceStore.issueLabels) {
      const grp = lbl.groupId
        ? workspaceStore.labelGroupsById.get(lbl.groupId)
        : null;
      list.push({
        field: 'label',
        fieldLabel: 'Label',
        value: lbl.id,
        label: grp ? `${grp.name} / ${lbl.name}` : lbl.name,
        icon: (
          <span
            className="w-2.5 h-2.5 rounded-[2px] shrink-0"
            style={{ backgroundColor: lbl.color }}
          />
        ),
      });
    }

    const duePresets: { value: string; label: string }[] = [
      { value: 'overdue', label: 'Overdue' },
      { value: 'today', label: 'Due today' },
      { value: 'upcoming', label: 'Upcoming' },
      { value: 'has_date', label: 'Has due date' },
      { value: 'no_date', label: 'No due date' },
    ];
    for (const dp of duePresets) {
      list.push({
        field: 'dueDate',
        fieldLabel: 'Due date',
        value: dp.value,
        label: dp.label,
        icon: <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />,
      });
    }

    return list;
  }, [
    isProjects,
    workspaceStore.projects,
    workspaceStore.labels,
    workspaceStore.labelGroups,
    workspaceStore.workflowStates,
    workspaceStore.projectStatuses,
    workspaceStore.domains,
    multiDomain,
  ]);

  const q = query.trim().toLowerCase();

  const displayedItems = useMemo(() => {
    if (selectedField) {
      return allValues
        .filter((v) => v.field === selectedField)
        .filter((v) => !q || v.label.toLowerCase().includes(q));
    }
    if (q) {
      return allValues.filter(
        (v) =>
          v.label.toLowerCase().includes(q) ||
          v.fieldLabel.toLowerCase().includes(q)
      );
    }
    return null;
  }, [allValues, selectedField, q]);

  const itemCount = displayedItems ? displayedItems.length : fieldDefs.length;

  useEffect(() => {
    setHighlightIdx(0);
  }, [selectedField, q]);

  const isOptionActive = (opt: FilterValueOption) => {
    if (isProjects) {
      return workspaceStore.activeProjectFilters.some(
        (r) =>
          r.field === opt.field &&
          r.operator === operator &&
          r.value === opt.value
      );
    }
    return workspaceStore.activeFilters.some(
      (r) =>
        r.field === opt.field &&
        r.operator === operator &&
        r.value === opt.value
    );
  };

  const applyValue = (opt: FilterValueOption) => {
    if (isProjects) {
      const existing = workspaceStore.activeProjectFilters.find(
        (r) =>
          r.field === opt.field &&
          r.operator === operator &&
          r.value === opt.value
      );
      if (existing) {
        workspaceStore.removeProjectFilter(existing.id);
      } else {
        workspaceStore.addProjectFilter({
          field: opt.field as ProjectFilterField,
          operator,
          value: opt.value,
        });
      }
      return;
    }

    const existing = workspaceStore.activeFilters.find(
      (r) =>
        r.field === opt.field &&
        r.operator === operator &&
        r.value === opt.value
    );
    if (existing) {
      workspaceStore.removeFilterRule(existing.id);
    } else {
      workspaceStore.addFilterRule({
        field: opt.field as FilterField,
        operator,
        value: opt.value,
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (selectedField) {
        setSelectedField(null);
        setQuery('');
      } else {
        onClose();
      }
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      setOperator((prev) => (prev === 'is' ? 'is_not' : 'is'));
      return;
    }

    if (e.key === 'Backspace' && query === '' && selectedField) {
      e.preventDefault();
      setSelectedField(null);
      return;
    }

    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'n')) {
      e.preventDefault();
      if (itemCount > 0) setHighlightIdx((prev) => (prev + 1) % itemCount);
      return;
    }

    if (e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'p')) {
      e.preventDefault();
      if (itemCount > 0) setHighlightIdx((prev) => (prev - 1 + itemCount) % itemCount);
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (displayedItems) {
        const picked = displayedItems[highlightIdx];
        if (picked) {
          applyValue(picked);
          onClose();
        }
      } else {
        const pickedField = fieldDefs[highlightIdx];
        if (pickedField) {
          setSelectedField(pickedField.field);
          setQuery('');
        }
      }
    }
  };

  return (
    <OverlayPopover
      ariaLabel={isProjects ? 'Filter projects' : 'Filter issues'}
      onClose={onClose}
      widthClass="w-[388px]"
      hideHeader
      handleEscape={false}
      footer={
        <>
          <span className="text-[11px] text-muted">Tab toggles is / is not</span>
          <span className="text-[11px] text-muted">Enter to apply</span>
        </>
      }
    >
      <div className="px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
        <div className="flex items-center gap-1.5 min-w-0">
          {selectedField ? (
            <button
              type="button"
              onClick={() => {
                setSelectedField(null);
                setQuery('');
              }}
              className="inline-flex items-center gap-1 text-zinc-300 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>
                {fieldDefs.find((f) => f.field === selectedField)?.label}
              </span>
            </button>
          ) : (
            <span>{isProjects ? 'Filter projects' : 'Add filter rule'}</span>
          )}
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-[5px] bg-white/[0.04] border border-white/[0.07]">
          <button
            type="button"
            onClick={() => setOperator('is')}
            className={`px-2 py-0.5 rounded-[4px] text-[10px] font-medium cursor-pointer ${
              operator === 'is'
                ? 'bg-[#5E6AD2] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            is
          </button>
          <button
            type="button"
            onClick={() => setOperator('is_not')}
            className={`px-2 py-0.5 rounded-[4px] text-[10px] font-medium cursor-pointer ${
              operator === 'is_not'
                ? 'bg-[#5E6AD2] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            is not
          </button>
        </div>
      </div>

      <div className="px-3.5 pb-2.5 border-b border-white/[0.07]">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            selectedField
              ? 'Filter values...'
              : isProjects
                ? 'Filter by status, priority, health, label, date...'
                : 'Filter by status, priority, project, label, or due date...'
          }
          className="w-full bg-transparent text-[13px] text-zinc-100 placeholder:text-muted focus:outline-none"
        />
      </div>

      <div className="py-1.5 max-h-[290px] overflow-y-auto">
        {!displayedItems ? (
          fieldDefs.map((f, idx) => {
            const isHighlighted = idx === highlightIdx;
            return (
              <button
                key={f.field}
                type="button"
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => {
                  setSelectedField(f.field);
                  setQuery('');
                }}
                className={`w-full px-3.5 h-8 flex items-center justify-between text-[13px] cursor-pointer ${
                  isHighlighted
                    ? 'bg-white/[0.08] text-zinc-100'
                    : 'text-zinc-300 hover:bg-white/[0.04]'
                }`}
              >
                <span>{f.label}</span>
                <ChevronRight className="w-3.5 h-3.5 text-muted" />
              </button>
            );
          })
        ) : displayedItems.length === 0 ? (
          <div className="px-3.5 py-4 text-center text-[12px] text-muted">
            No matching filter values
          </div>
        ) : (
          displayedItems.map((opt, idx) => {
            const isHighlighted = idx === highlightIdx;
            const isActive = isOptionActive(opt);
            return (
              <button
                key={`${opt.field}:${opt.value}`}
                type="button"
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => {
                  applyValue(opt);
                  onClose();
                }}
                className={`w-full px-3.5 h-8 flex items-center justify-between gap-2 text-[13px] cursor-pointer ${
                  isHighlighted
                    ? 'bg-white/[0.08] text-zinc-100'
                    : 'text-zinc-300 hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {opt.icon}
                  {!selectedField && (
                    <span className="text-[11px] text-muted shrink-0">
                      {opt.fieldLabel} {operator === 'is' ? 'is' : 'is not'}
                    </span>
                  )}
                  <span className="truncate">{opt.label}</span>
                </span>
                {isActive && <Check className="w-3.5 h-3.5 text-[#7C86E8] shrink-0" />}
              </button>
            );
          })
        )}
      </div>
    </OverlayPopover>
  );
});
