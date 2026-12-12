"use client";
import LoadingSkeleton from '@/components/loading-skeleton';


import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';
import { priorities, statuses, taskDateTime, type StaffTask } from '@/lib/staff-tasks';
import { useUserRole } from '@/lib/use-user-role';

export default function TaskCalendarPage() {
  const role = useUserRole();
  const router = useRouter();
  const [month, setMonth] = useState(() => new Date());
  const [tasks, setTasks] = useState<StaffTask[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (role !== 'TEAM_MEMBER') return;
    const controller = new AbortController();
    api<StaffTask[]>('/staff-tasks', { signal: controller.signal })
      .then(setTasks)
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [role]);

  useEffect(() => { if (role === 'ADMIN' || role === 'CLIENT') router.replace('/dashboard'); }, [role, router]);

  const year = month.getFullYear();
  const index = month.getMonth();
  const firstWeekday = (new Date(year, index, 1).getDay() + 6) % 7;
  const days = new Date(year, index + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((firstWeekday + days) / 7) * 7 }, (_, cell) => cell - firstWeekday + 1);
  const inMonth = (value: string) => { const date = new Date(value); return date.getFullYear() === year && date.getMonth() === index; };
  const monthTasks = tasks?.filter(task => (!!task.deadline && inMonth(task.deadline)) || (!!task.allottedAt && inMonth(task.allottedAt))) ?? [];
  const dayTasks = (day: number) => monthTasks.flatMap(task => [
    ...(task.allottedAt && inMonth(task.allottedAt) && new Date(task.allottedAt).getDate() === day ? [{ task, label: 'Allotted', value: task.allottedAt }] : []),
    ...(task.deadline && inMonth(task.deadline) && new Date(task.deadline).getDate() === day ? [{ task, label: 'Deadline', value: task.deadline }] : []),
  ]);

  if (!tasks && !error) return <LoadingSkeleton calendar />;
  return <><div className="mx-auto max-w-[1500px] px-5 py-8 md:px-9">
    <header className="mb-6"><h1 className="text-3xl font-extrabold">Task calendar</h1><p className="mt-1 text-sm text-slate-600">Your task allotted dates and deadlines.</p></header>
    {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <h2 className="text-xl font-extrabold">{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2>
        <div className="flex items-center gap-2">
          <button className="btn btn-light" aria-label="Previous month" onClick={() => setMonth(new Date(year, index - 1, 1))}><ChevronLeft size={18}/></button>
          <button className="btn btn-light" onClick={() => setMonth(new Date())}>Today</button>
          <button className="btn btn-light" aria-label="Next month" onClick={() => setMonth(new Date(year, index + 1, 1))}><ChevronRight size={18}/></button>
        </div>
      </div>
      <div className="calendar-scroll" role="region" aria-label="Task deadlines by day" tabIndex={0}>
        <div className="calendar-weekdays grid grid-cols-7 py-2 text-center text-xs font-bold text-slate-500">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <div key={day}>{day}</div>)}</div>
        <div className="calendar-grid">{cells.map((day, cell) => <div key={cell} className={'calendar-cell ' + (day < 1 || day > days ? 'bg-slate-50' : '')}>
          {day >= 1 && day <= days && <><div className="mb-2 text-xs font-bold text-slate-600">{day}</div>{dayTasks(day).map(({task, label, value}) => <Link key={task.id + label} href={'/tasks?task=' + encodeURIComponent(task.id)} className={'mb-1 block rounded-md border-l-2 px-2 py-1 text-xs ' + (label === 'Allotted' ? 'border-blue-500 bg-blue-50' : 'border-brand bg-red-50')}>
            <span className="block font-bold [overflow-wrap:anywhere]">{task.title}</span><span className="block text-slate-600">{label} · {new Date(value).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span>
          </Link>)}</>}
        </div>)}</div>
      </div>
    </section>
    <section className="panel mt-5 p-5"><h2 className="mb-3 text-lg font-extrabold">Deadlines this month</h2>
      {tasks && !monthTasks.length && <p className="text-sm text-slate-600">No task deadlines this month.</p>}
      {monthTasks.map(task => <Link key={task.id} href={'/tasks?task=' + encodeURIComponent(task.id)} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 py-3 text-sm hover:text-brand"><span className="font-bold">{task.title} <span className="font-normal text-slate-600">· {task.priority ? priorities[task.priority] : 'No priority'} · {statuses[task.status]}</span></span><span>{task.allottedAt && <span>Allotted {taskDateTime.format(new Date(task.allottedAt))} · </span>}{task.deadline ? 'Due ' + taskDateTime.format(new Date(task.deadline)) : 'No deadline'}</span></Link>)}
    </section>
  </div></>;
}
