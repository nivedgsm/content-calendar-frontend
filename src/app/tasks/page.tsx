"use client";

import { CalendarClock, ClipboardList, MessageSquare, Paperclip, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AppShell from '@/components/app-shell';
import { api } from '@/lib/api';
import { departments, priorities, statuses, taskDateTime, taskTypes, type StaffTask } from '@/lib/staff-tasks';
import { useUserRole } from '@/lib/use-user-role';
import TaskDetails from './task-details';
import { TaskForm, TaskOptions } from './task-forms';

type Dialog = { type: 'create' } | { type: 'detail'; id: string } | { type: 'edit'; task: StaffTask };

const priorityColors: Record<StaffTask['priority'], string> = {
  URGENT: 'bg-red-100 text-red-800',
  HIGH: 'bg-orange-100 text-orange-800',
  MEDIUM: 'bg-amber-100 text-amber-900',
  LOW: 'bg-slate-100 text-slate-700',
};

export default function TasksPage() {
  return <AppShell><TaskList/></AppShell>;
}

function TaskList() {
  const searchParams = useSearchParams();
  const requestedTask = searchParams.get('task');
  const role = useUserRole();
  const isAdmin = role === 'ADMIN';
  const [tasks, setTasks] = useState<StaffTask[] | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<'deadline' | 'priority'>('deadline');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => { if (requestedTask) setDialog({ type: 'detail', id: requestedTask }); }, [requestedTask]);

  useEffect(() => {
    if (!role || role === 'CLIENT') return;
    const controller = new AbortController();
    api<StaffTask[]>('/staff-tasks', { signal: controller.signal })
      .then(setTasks)
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [role, reload]);

  function updateList(task: StaffTask) {
    setTasks(items => [...(items ?? []).filter(item => item.id !== task.id), task]
      .sort((a, b) => a.deadline.localeCompare(b.deadline) || a.id.localeCompare(b.id)));
  }

  function open(next: Dialog) {
    setDialog(next);
  }

  const priorityOrder: Record<StaffTask['priority'], number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  const visible = tasks?.filter(task => !status || task.status === status).sort((a, b) =>
    (sort === 'priority' ? priorityOrder[a.priority] - priorityOrder[b.priority] : 0)
    || a.deadline.localeCompare(b.deadline)
    || a.id.localeCompare(b.id));

  return <div className="mx-auto max-w-[1300px] px-5 py-8 md:px-9">
    <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-3xl font-extrabold">{isAdmin ? 'Staff tasks' : 'My tasks'}</h1>
        <p className="mt-1 text-sm text-slate-600">{isAdmin ? 'Assign work and track your team’s progress.' : 'View your assignments, deadlines, and feedback.'}</p>
      </div>
      {isAdmin && <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => open({ type: 'create' })}><Plus size={16}/> New task</button>
      </div>}
    </header>

    <section className="panel overflow-hidden" aria-labelledby="task-list-heading">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 id="task-list-heading" className="flex items-center gap-2 text-lg font-extrabold"><ClipboardList size={19} className="text-brand"/> To-do list</h2>
        <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:gap-4">
          <label className="block min-w-0 text-xs font-bold text-slate-600">
            <span className="mb-1.5 block whitespace-nowrap">Status</span>
            <select className="field w-full min-w-0 py-2 text-sm sm:w-40" value={status} onChange={event => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              <TaskOptions options={statuses}/>
            </select>
          </label>
          <label className="block min-w-0 text-xs font-bold text-slate-600">
            <span className="mb-1.5 block whitespace-nowrap">Sort by</span>
            <select className="field w-full min-w-0 py-2 text-sm sm:w-48" value={sort} onChange={event => setSort(event.target.value as 'deadline' | 'priority')}>
              <option value="deadline">Deadline</option>
              <option value="priority">Priority · urgent first</option>
            </select>
          </label>
        </div>
      </div>
      {error ? <div className="flex flex-wrap items-center gap-3 px-5 py-6">
        <p role="alert" className="text-sm text-red-700">{error}</p>
        <button className="btn btn-light" onClick={() => { setError(''); setReload(value => value + 1); }}>Retry</button>
      </div> : !visible ? <p role="status" className="p-5 text-sm text-slate-600">Loading tasks…</p> : !visible.length ?
        <p className="px-5 py-10 text-center text-sm text-slate-600">
          {status ? 'No tasks with this status.' : isAdmin ? 'Create a task to assign work to a staff member.' : 'You have no assigned tasks yet.'}
        </p>
        : <ul className="divide-y divide-slate-100">{visible.map(task => <li key={task.id}>
          <button type="button" className="block w-full px-4 py-4 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:px-5"
            onClick={() => open({ type: 'detail', id: task.id })}>
            <span className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-base font-extrabold">{task.title}</span>
              <span className={'badge ' + priorityColors[task.priority]}>{priorities[task.priority]}</span>
              <span className={'rounded-md px-2 py-1 text-xs font-bold ' + (task.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-700')}>
                {statuses[task.status]}
              </span>
            </span>
            <span className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-slate-600">{task.description}</span>
            <span className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-600">
              <span>{task.assignee?.name ?? 'Unassigned'}</span>
              <span>{departments[task.department]} · {taskTypes[task.type]}</span>
              <span className="inline-flex items-center gap-1"><CalendarClock size={14}/> <time dateTime={task.deadline}>{taskDateTime.format(new Date(task.deadline))}</time></span>
              {task._count.comments > 0 && <span className="inline-flex items-center gap-1"><MessageSquare size={14}/> {task._count.comments} {task._count.comments === 1 ? 'comment' : 'comments'}</span>}
              {task._count.attachments > 0 && <span className="inline-flex items-center gap-1"><Paperclip size={14}/> {task._count.attachments} {task._count.attachments === 1 ? 'file' : 'files'}</span>}
            </span>
          </button>
        </li>)}</ul>}
    </section>

    {(dialog?.type === 'create' || dialog?.type === 'edit') && <TaskForm
      task={dialog.type === 'edit' ? dialog.task : undefined}
      onClose={() => setDialog(dialog.type === 'edit' ? { type: 'detail', id: dialog.task.id } : null)}
      onSaved={task => {
        updateList(task);
        setDialog({ type: 'detail', id: task.id });
      }}
    />}
    {dialog?.type === 'detail' && <TaskDetails id={dialog.id} onUpdate={updateList} onClose={() => setDialog(null)}
      onEdit={isAdmin ? task => setDialog({ type: 'edit', task }) : undefined}
      onDeleted={isAdmin ? id => setTasks(items => items?.filter(task => task.id !== id) ?? null) : undefined}/>}
  </div>;
}
