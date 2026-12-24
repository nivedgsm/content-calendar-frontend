"use client";
import { SkeletonRows } from '@/components/loading-skeleton';


import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarDays, ClipboardList, FileText } from 'lucide-react';
import { api } from '@/lib/api';
import { priorities, statuses, taskDateTime, type StaffTask } from '@/lib/staff-tasks';

export default function StaffOverview({ name }: { name?: string }) {
  const [tasks, setTasks] = useState<StaffTask[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api<StaffTask[]>('/staff-tasks', { signal: controller.signal })
      .then(setTasks)
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, []);

  const now = Date.now();
  const open = tasks?.filter(task => task.status !== 'COMPLETED') ?? [];
  const overdue = open.filter(task => task.deadline && new Date(task.deadline).getTime() < now);
  const review = open.filter(task => task.status === 'REVIEW');
  const upcoming = open.slice(0, 6);

  return <div className="mx-auto max-w-[1300px] px-5 py-8 md:px-9">
    <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-3xl font-extrabold">Welcome, {name || 'team member'}</h1><p className="mt-1 text-sm text-slate-600">Your assignments and upcoming deadlines.</p></div>
      <div className="flex flex-wrap gap-2"><Link prefetch={false} href="/work-logs" className="btn btn-light"><FileText size={16}/> Daily work log</Link><Link prefetch={false} href="/task-calendar" className="btn btn-primary"><CalendarDays size={16}/> View task calendar</Link></div>
    </header>
    {error && <p role="alert" className="mb-5 text-sm text-red-700">{error}</p>}
    <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {([['Open tasks', open.length], ['Overdue', overdue.length], ['In review', review.length], ['Completed', tasks?.filter(task => task.status === 'COMPLETED').length ?? 0]] as const).map(([label, count]) =>
        <div key={label} className="panel stat-card"><div className="text-xs font-bold text-slate-500">{label}</div><div className="mt-4 text-3xl font-extrabold">{tasks ? count : '—'}</div></div>)}
    </div>
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><h2 className="flex items-center gap-2 text-lg font-extrabold"><ClipboardList size={19} className="text-brand"/> Upcoming tasks</h2><Link prefetch={false} href="/tasks" className="text-sm font-bold text-brand">View all tasks</Link></div>
      {!tasks && !error && <SkeletonRows label="Loading your tasks" />}
      {tasks && !upcoming.length && <p className="p-5 text-sm text-slate-600">You have no open tasks.</p>}
      {upcoming.map(task => <Link prefetch={false} href={'/tasks?task=' + encodeURIComponent(task.id)} key={task.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 hover:bg-slate-50">
        <div><div className="font-bold">{task.title}</div><div className="mt-1 text-xs text-slate-600">{task.priority ? priorities[task.priority] : 'No priority'} · {statuses[task.status]}</div></div>
        {task.deadline ? <time dateTime={task.deadline} className="text-sm font-semibold text-slate-600">{taskDateTime.format(new Date(task.deadline))}</time> : <span>No deadline</span>}
      </Link>)}
    </section>
  </div>;
}
