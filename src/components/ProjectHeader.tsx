import { useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { Calendar, Flag, X } from 'lucide-react';
import {
  PRIORITY_META,
  PROJECT_HEALTH_META,
} from '../data/seed';
import { formatShortDate, workspaceStore } from '../store/workspaceStore';
import { Project } from '../types/issue';
import { PriorityIcon, ProjectHealthIcon, ProjectStatusIcon } from './Icons';
import { ProjectBadge, ProjectIconColorPopover } from './ui/ProjectIconPicker';
import { SegmentedProgressBar } from './ui/SharedPrimitives';

interface ProjectHeaderProps {
  project: Project;
}

export const ProjectHeader = observer(function ProjectHeader({
  project,
}: ProjectHeaderProps) {
  const [titleDraft, setTitleDraft] = useState(project.name);
  const [editingColor, setEditingColor] = useState(false);

  const titleRef = useRef<HTMLInputElement>(null);
  const lastSignalRef = useRef(workspaceStore.projectRenameSignal);

  useEffect(() => {
    setTitleDraft(project.name);
  }, [project.id, project.name]);

  useEffect(() => {
    if (workspaceStore.projectRenameSignal !== lastSignalRef.current) {
      lastSignalRef.current = workspaceStore.projectRenameSignal;
      titleRef.current?.focus();
      titleRef.current?.select();
    }
  }, [workspaceStore.projectRenameSignal]);

  const stats = workspaceStore.getProjectStats(project.id);
  const statusDef = workspaceStore.getProjectStatusDef(project.status);
  const activeMilestone = workspaceStore.activeMilestoneFilterId
    ? project.milestones.find((m) => m.id === workspaceStore.activeMilestoneFilterId) ??
      null
    : null;
  const nextMilestone = project.milestones.find((m) => !m.completed) ?? null;

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== project.name) {
      workspaceStore.updateProject(project.id, { name: trimmed });
    } else {
      setTitleDraft(project.name);
    }
  };

  return (
    <section className="border-b border-white/[0.05] bg-[#131316] shrink-0">
      <div className="px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Project icon/color badge, inline project title, segmented progress & next/active milestone */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setEditingColor((v) => !v)}
              title="Change project icon and color"
              aria-label="Change project icon and color"
              className="rounded-[5px] hover:bg-white/[0.06] p-0.5 -m-0.5 cursor-pointer flex items-center justify-center transition-colors"
            >
              <ProjectBadge color={project.color} icon={project.icon} fallbackKey={project.id} size="sm" />
            </button>
            {editingColor && (
              <div className="absolute left-0 top-7 z-40">
                <ProjectIconColorPopover
                  color={project.color}
                  icon={project.icon}
                  onChangeColor={(c) => workspaceStore.updateProject(project.id, { color: c })}
                  onChangeIcon={(ic) => workspaceStore.updateProject(project.id, { icon: ic })}
                  onClose={() => setEditingColor(false)}
                />
              </div>
            )}
          </div>

          <input
            ref={titleRef}
            type="text"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            aria-label="Project title"
            className="min-w-[120px] max-w-[300px] bg-transparent text-[13px] font-semibold text-zinc-100 focus:outline-none focus:bg-white/[0.04] px-1.5 -mx-1.5 rounded-[4px]"
          />

          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <SegmentedProgressBar
              total={stats.total}
              done={stats.done}
              inProgress={stats.inProgress}
              widthClass="w-16"
              heightClass="h-1.5"
            />
            <span className="text-[11px] font-mono tabular-nums text-zinc-400">
              {stats.done}/{stats.total} ({stats.progressPct}%)
              {stats.overdue > 0 ? (
                <span className="text-red-400"> · {stats.overdue} overdue</span>
              ) : null}
            </span>
          </div>

          {activeMilestone || workspaceStore.activeMilestoneFilterId === '__none__' ? (
            <div className="inline-flex items-center gap-1.5 h-6 pl-2 pr-1 rounded-[5px] bg-[#5E6AD2]/[0.18] border border-[#5E6AD2]/50 text-[11px] text-zinc-100 shrink-0">
              <Flag className="w-3 h-3 text-[#8A94F0]" />
              <span className="truncate max-w-[180px] font-medium">
                {activeMilestone ? activeMilestone.title : 'No milestone'}
              </span>
              <button
                type="button"
                onClick={() => workspaceStore.setMilestoneFilter(null)}
                aria-label="Clear milestone filter"
                className="p-0.5 rounded hover:bg-white/[0.1] text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : nextMilestone ? (
            <button
              type="button"
              onClick={() => workspaceStore.setMilestoneFilter(nextMilestone.id)}
              title={`Filter issues by ${nextMilestone.title}`}
              className="hidden xl:inline-flex items-center gap-1.5 h-6 px-2 rounded-[5px] hover:bg-white/[0.05] text-[11px] text-zinc-400 hover:text-zinc-200 truncate max-w-[220px] cursor-pointer"
            >
              <Flag className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="truncate">{nextMilestone.title}</span>
              {nextMilestone.targetDate && (
                <span className="font-mono text-[10px] text-muted tabular-nums shrink-0">
                  {formatShortDate(nextMilestone.targetDate)}
                </span>
              )}
            </button>
          ) : null}
        </div>

        {/* Right: Quick inline property triggers */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => workspaceStore.setProjectTab('overview')}
            title="View status updates & project health"
            className="h-6 px-2 rounded-[5px] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] inline-flex items-center gap-1.5 text-[11px] cursor-pointer whitespace-nowrap"
          >
            <ProjectHealthIcon health={project.health ?? null} className="w-3 h-3" />
            <span
              className={
                project.health
                  ? PROJECT_HEALTH_META[project.health].textClass
                  : 'text-zinc-400'
              }
            >
              {project.health
                ? PROJECT_HEALTH_META[project.health].label
                : 'No update'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => workspaceStore.openPicker('projectStatus', project.id)}
            className="h-6 px-2 rounded-[5px] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] inline-flex items-center gap-1.5 text-[11px] text-zinc-200 cursor-pointer whitespace-nowrap"
          >
            <ProjectStatusIcon
              status={project.status}
              category={statusDef.category}
              color={statusDef.color}
              className="w-3 h-3"
            />
            <span>{statusDef.name}</span>
          </button>

          <button
            type="button"
            onClick={() => workspaceStore.openPicker('projectPriority', project.id)}
            className="h-6 px-2 rounded-[5px] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] inline-flex items-center gap-1.5 text-[11px] text-zinc-200 cursor-pointer whitespace-nowrap"
          >
            <PriorityIcon priority={project.priority} className="w-3 h-3" />
            <span>{PRIORITY_META[project.priority].label}</span>
          </button>

          <button
            type="button"
            onClick={() => workspaceStore.openPicker('projectTargetDate', project.id)}
            className="hidden sm:inline-flex h-6 px-2 rounded-[5px] bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] items-center gap-1.5 text-[11px] font-mono tabular-nums text-zinc-300 cursor-pointer whitespace-nowrap"
          >
            <Calendar className="w-3 h-3 text-muted" />
            <span>
              {project.startDate && project.targetDate
                ? `${formatShortDate(project.startDate)} → ${formatShortDate(project.targetDate)}`
                : project.targetDate
                  ? formatShortDate(project.targetDate)
                  : project.startDate
                    ? `From ${formatShortDate(project.startDate)}`
                    : 'Dates'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => workspaceStore.setView('projects')}
            className="hidden md:inline-flex h-6 px-2 rounded-[5px] hover:bg-white/[0.06] text-[11px] text-zinc-400 hover:text-zinc-200 items-center cursor-pointer whitespace-nowrap"
          >
            All projects
          </button>
        </div>
      </div>
    </section>
  );
});
