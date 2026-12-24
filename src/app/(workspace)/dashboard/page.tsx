
"use client";
import LoadingSkeleton, { SkeletonRows } from '@/components/loading-skeleton';


import { useEffect, useState } from 'react';
import { fmtDate, readSnapshot, refreshSnapshot } from '@/lib/api';
import { adSpendGstNotice, formatMarketingMetrics, marketingImageThumbnail, marketingImageUrls, type MarketingActivity } from '@/lib/marketing-performance';
import { Users, CalendarDays, Video, ArrowUpRight, Plus, BarChart3, IndianRupee, ClipboardList, FileText } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import StaffOverview from '@/components/staff-overview';
import { compareTaskDeadlines, priorities, statuses, taskDateTime, type StaffTask } from '@/lib/staff-tasks';
const TaskForm = dynamic(() => import('../tasks/task-forms').then(module => module.TaskForm));

type RecentWorkLog = { id: string; workDate: string; summary: string; user: { name: string }; task: { title: string } | null };
type MarketingSummary = { activeCampaigns: number; spendRupees: string | number };

export default function Dashboard() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [user, setUser] = useState<any>({});
  const [marketingSummary, setMarketingSummary] = useState<MarketingSummary | null>(null);
  const [recentMarketing, setRecentMarketing] = useState<MarketingActivity[] | null>(null);
  const [marketingError, setMarketingError] = useState('');
  const [summaryError, setSummaryError] = useState('');
  const [staffTasks, setStaffTasks] = useState<StaffTask[] | null>(null);
  const [workLogs, setWorkLogs] = useState<RecentWorkLog[] | null>(null);
  const [staffError, setStaffError] = useState('');
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [taskReload, setTaskReload] = useState(0);

  useEffect(() => {
    let currentUser: { role?: string; name?: string } = {};
    try { currentUser = JSON.parse(sessionStorage.getItem('cf_user') || '{}') ?? {}; }
    catch {}
    setUser(currentUser);
    if (!currentUser.role || !sessionStorage.getItem('cf_access')) return;

    const controller = new AbortController();
    const { signal } = controller;
    function load<T>(path: string, update: (data: T) => void) {
      const previous = readSnapshot<T>(path);
      if (previous !== undefined) update(previous);
      return refreshSnapshot<T>(path, signal).then(result => {
        if (!signal.aborted) update(result);
      });
    }

    if (currentUser.role !== 'TEAM_MEMBER') {
      load('/dashboard/stats', setData)
        .catch(e => { if (!signal.aborted) setErr(e.message); });
    }

    if (currentUser.role === 'CLIENT') {
      const month = new Date().toISOString().slice(0, 7);
      load<MarketingSummary>(`/marketing-performance/summary?month=${month}`, setMarketingSummary)
        .catch(e => { if (!signal.aborted) setSummaryError(e.message || 'Could not load marketing totals.'); });
      load<MarketingActivity[]>('/marketing-performance?limit=5', setRecentMarketing)
        .catch(e => {
          if (!signal.aborted) setMarketingError(e.message || 'Could not load ad performance updates.');
        });
    }

    if (currentUser.role === 'ADMIN') {
      Promise.all([
        load<StaffTask[]>('/staff-tasks', setStaffTasks),
        load<RecentWorkLog[]>('/work-logs', setWorkLogs),
      ])
        .catch(e => { if (!signal.aborted) setStaffError(e.message || 'Could not load team activity.'); });
    }

    return () => controller.abort();
  }, [taskReload]);

  if (!user.role) return <LoadingSkeleton />;
  const clientView = user.role === 'CLIENT';
  if (user.role === 'TEAM_MEMBER') return <><StaffOverview name={user.name}/></>;
  const now = new Date();
  const openTasks = staffTasks?.filter(task => task.status !== 'COMPLETED') ?? [];
  const dueTasks = [...openTasks].sort(compareTaskDeadlines).slice(0, 5);
  const overdueTasks = openTasks.filter(task => task.deadline && new Date(task.deadline).getTime() < now.getTime());
  const reviewTasks = openTasks.filter(task => task.status === 'REVIEW');

  const formatRupees = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  });

  const stats = clientView
    ? [
        ['Planned content', data?.contents ?? '—', CalendarDays, '#7567F8', 'For your brand'],
        ['Upcoming shoots', data?.shoots ?? '—', Video, '#E59B43', 'For your brand'],
        ['Active campaigns', marketingSummary?.activeCampaigns ?? '\u2014', BarChart3, '#bf2026', 'Running right now'],
        ['Marketing spend', marketingSummary ? formatRupees.format(Number(marketingSummary.spendRupees)) : '\u2014', IndianRupee, '#504c4d', 'This month']
      ]
    : [
        ['Active clients', data?.clients ?? '—', Users, '#7567F8'],
        ['Planned content', data?.contents ?? '—', CalendarDays, '#19A58A'],
        ['Upcoming shoots', data?.shoots ?? '—', Video, '#E59B43']
      ];

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });

  return (
    <>
      <div className="px-5 md:px-9 py-8 max-w-[1500px] mx-auto">

        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <div className="text-xs font-bold tracking-widest text-brand">
              {today.toUpperCase()}
            </div>

            <h1 className="text-3xl font-extrabold mt-2">
              {clientView
                ? `Welcome, ${user.name || 'to your workspace'}`
                : 'Good to see you, team'
              } <span></span>
            </h1>

            <p className="text-sm text-slate-500 mt-1">
              {clientView
                ? 'See your upcoming content and review work.'
                : 'Here is what is happening.'
              }
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
          {user.role === 'ADMIN' && <button type="button" className="btn btn-light" onClick={() => setNewTaskOpen(true)}>
            <Plus size={16} /> New task
          </button>}
          <Link prefetch={false} href="/calendar" className="btn btn-primary">
            {clientView ? (
              <>
                <CalendarDays size={16} />
                View content calendar
              </>
            ) : (
              <>
                <Plus size={16} />
                Plan content
              </>
            )}
          </Link>
          </div>
        </div>

        {!clientView && <div className="mb-7 space-y-5">
          {staffError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{staffError}</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([['Open tasks', openTasks.length, '/tasks'], ['Overdue tasks', overdueTasks.length, '/tasks'], ['In review', reviewTasks.length, '/tasks'], ['Work log entries', workLogs?.length ?? 0, '/work-logs']] as const).map(([label, count, href]) =>
              <Link prefetch={false} key={label} href={href} className="panel stat-card transition-colors hover:bg-slate-50">
                <div className="text-xs font-bold text-slate-500">{label}</div>
                <div className="mt-4 text-3xl font-extrabold">{(href === '/work-logs' ? workLogs : staffTasks) ? count : '—'}</div>
              </Link>)}
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="panel overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5"><h2 className="flex items-center gap-2 text-lg font-extrabold"><ClipboardList size={19} className="text-brand"/> Upcoming staff tasks</h2><Link prefetch={false} href="/tasks" className="text-sm font-bold text-brand">All tasks</Link></div>
              {!staffTasks ? staffError ? <p className="p-5 text-sm text-slate-500">Team activity unavailable.</p> : <SkeletonRows label="Loading tasks" /> : !dueTasks.length ? <p className="p-5 text-sm text-slate-500">No open tasks.</p> : dueTasks.map(task =>
                <Link prefetch={false} key={task.id} href={`/tasks?task=${encodeURIComponent(task.id)}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 hover:bg-slate-50">
                  <span className="min-w-0"><span className="block truncate text-sm font-bold">{task.title}</span><span className="text-xs text-slate-600">{task.assignee?.name ?? 'Unassigned'} · {task.priority ? priorities[task.priority] : 'No priority'} · {statuses[task.status]}</span></span>
                  {task.deadline ? <time className="text-xs font-semibold text-slate-600" dateTime={task.deadline}>{taskDateTime.format(new Date(task.deadline))}</time> : <span>No deadline</span>}
                </Link>)}
            </section>
            <section className="panel overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5"><h2 className="flex items-center gap-2 text-lg font-extrabold"><FileText size={19} className="text-brand"/> Recent work logs</h2><Link prefetch={false} href="/work-logs" className="text-sm font-bold text-brand">All logs</Link></div>
              {!workLogs ? staffError ? <p className="p-5 text-sm text-slate-500">Team activity unavailable.</p> : <SkeletonRows label="Loading work logs" /> : !workLogs.length ? <p className="p-5 text-sm text-slate-500">No work logs yet.</p> : workLogs.slice(0, 5).map(log =>
                <div key={log.id} className="border-b border-slate-100 px-5 py-3"><div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-bold">{log.user.name}</span><time className="text-xs text-slate-600" dateTime={log.workDate}>{fmtDate(log.workDate)}</time></div><p className="mt-1 line-clamp-2 text-xs text-slate-600">{log.summary}</p></div>)}
            </section>
          </div>
          <div className="flex flex-wrap gap-2"><Link prefetch={false} href="/employees" className="btn btn-light">Employees</Link><Link prefetch={false} href="/shoots" className="btn btn-light">Shoot calendar</Link><Link prefetch={false} href="/marketing-performance" className="btn btn-light">Ad performance</Link><Link prefetch={false} href="/invoices" className="btn btn-light">Invoice generator</Link></div>
        </div>}

        {summaryError && <p role="alert" className="mb-4 text-sm text-red-600">{summaryError}</p>}
        {err && (
          <div className="panel p-4 text-sm text-red-600 mb-5">
            {err}. Check that the API is running.
          </div>
        )}

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-7">
          {stats.map(([label, value, Icon, color, detail]: any) => (
            <div className="panel stat-card" key={label}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">
                  {label}
                </span>

                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{
                    background: color + '18',
                    color
                  }}
                >
                  <Icon size={18} />
                </span>
              </div>

              <div className="mt-4 text-xl font-extrabold sm:mt-5 sm:text-3xl">
                {value}
              </div>

              <div className="text-[11px] text-slate-400 mt-1">
                {detail || (clientView ? 'For your brand' : 'Across your workspace')}
              </div>
            </div>
          ))}
        </div>

        <div className="grid xl:grid-cols-[1.5fr_1fr] gap-5">

          <section className="panel">
            <div className="p-5 flex justify-between items-center">
              <div>
                <h2 className="font-extrabold text-lg">
                  {clientView ? 'Your upcoming content' : 'Upcoming content'}
                </h2>

                <p className="text-xs text-slate-500 mt-1">
                  What is next on the publishing calendar
                </p>
              </div>

              <Link prefetch={false} href="/calendar" className="text-xs text-brand font-bold">
                View calendar <ArrowUpRight className="inline" size={14} />
              </Link>
            </div>

            {data?.recent?.length ? (
              data.recent.map((item: any) => (
                <div
                  key={item.id}
                  className="px-5 py-4 border-t border-slate-100 flex items-center gap-3"
                >
                  <div
                    className="w-1 h-10 rounded-full"
                    style={{ background: item.client.color }}
                  />

                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm truncate">
                      {item.title}
                    </div>

                    <div className="text-xs text-slate-400 mt-1">
                      {!clientView && `${item.client.name} · `}
                      {item.type}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs font-bold">
                      {fmtDate(item.date)}
                    </div>

                    <div className="text-[10px] text-slate-400 mt-1">
                      {item.status.replaceAll('_', ' ')}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-sm text-slate-400">
                No content is scheduled yet.
              </div>
            )}
          </section>

          <section className="panel p-5">
            <h2 className="font-extrabold text-lg">
              {clientView ? 'Content overview' : 'Workspace pulse'}
            </h2>

            <p className="text-xs text-slate-500 mt-1 mb-6">
              {clientView
                ? 'Keep track of your content progress.'
                : 'A quick snapshot of production.'
              }
            </p>

            <div className="space-y-5">
              {[
                ['Published', data?.published ?? 0, '#19A58A'],
                ['Total planned', data?.contents ?? 0, '#7567F8']
              ].map(([name, val, color]: any) => (
                <div key={name}>
                  <div className="flex justify-between text-xs mb-2">
                    <span className="font-semibold text-slate-600">
                      {name}
                    </span>
                    <b>{val}</b>
                  </div>

                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Number(val) * 8)}%`,
                        background: color
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {!clientView && (
              <div className="mt-8 p-4 rounded-xl bg-[#F5F3FF]">
                <div className="text-xs font-extrabold text-brand">
                  A BETTER WAY TO PLAN
                </div>

                <p className="text-sm font-bold mt-2">
                  Keep your whole team aligned.
                </p>

                <p className="text-xs text-slate-500 mt-1 leading-5">
                  Use client calendars and content workflows to keep every deliverable moving.
                </p>

                <Link prefetch={false}
                  href="/clients"
                  className="text-xs font-bold text-brand mt-3 inline-block"
                >
                  Manage clients →
                </Link>
              </div>
            )}
          </section>

        </div>

        {clientView && (
          <section className="panel mt-5">
            <div className="p-5 flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="font-extrabold text-lg">Recent ad performance updates</h2>
                <p className="text-xs text-slate-500 mt-1">Campaign activity</p>
              </div>
              <Link prefetch={false} href="/marketing-performance" className="text-xs text-brand font-bold">
                View ad calendar <ArrowUpRight className="inline" size={14} />
              </Link>
            </div>

            <p className="mx-5 mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-[15px] italic text-slate-500">{adSpendGstNotice}</p>
            {marketingError ? (
              <div role="alert" className="px-5 pb-6 text-sm text-red-600">{marketingError}</div>
            ) : !recentMarketing ? (
              <SkeletonRows label="Loading ad performance" />
            ) : recentMarketing.length ? recentMarketing.map(item => {
              const thumbnail = marketingImageThumbnail(marketingImageUrls(item)[0]);
              return (
              <div key={item.id} className="px-5 py-4 border-t border-slate-100 flex flex-wrap items-center gap-4">
                {thumbnail ? (
                  <img src={thumbnail} alt="" loading="lazy" decoding="async" className="w-14 h-14 rounded-xl object-cover bg-slate-100" />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-slate-100 grid place-items-center text-xs text-slate-400">Ad</div>
                )}
                <div className="min-w-0 flex-1 basis-36 break-words">
                  <div className="font-bold text-sm">{item.creativeName}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    {item.platform} · Uploaded {fmtDate(item.uploadedAt)}
                    {item.takenDownAt ? ` · Taken down ${fmtDate(item.takenDownAt)}` : ' · Active'}
                  </div>
                </div>
                <div className="font-extrabold text-sm">
                  {formatRupees.format(Number(item.spendRupees || 0))}
                </div>
                <dl className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3">
                  {formatMarketingMetrics(item, now).map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs text-slate-500">{label}</dt>
                      <dd className="text-sm font-semibold whitespace-pre-wrap break-words">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              );
            }) : (
              <div className="px-5 pb-6 text-sm text-slate-400">
                No ad performance updates have been shared yet.
              </div>
            )}
          </section>
        )}
      </div>
      {newTaskOpen && user.role === 'ADMIN' && <TaskForm onClose={() => setNewTaskOpen(false)} onSaved={saved => {
        setStaffTasks(current => current && [...current.filter(item => !saved.some(task => task.id === item.id)), ...saved]);
        setNewTaskOpen(false);
        setTaskReload(current => current + 1);
      }} />}
    </>
  );
}
