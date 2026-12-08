"use client";

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import AppShell from '@/components/app-shell';
import { api } from '@/lib/api';
import { useUserRole } from '@/lib/use-user-role';
import type { StaffTask } from '@/lib/staff-tasks';

type WorkLog = { id: string; workDate: string; summary: string; hours: string | null; user: { id: string; name: string }; task: { id: string; title: string } | null };
const today = () => new Date().toLocaleDateString('en-CA');

export default function WorkLogsPage() {
  const role = useUserRole();
  const isStaff = role === 'TEAM_MEMBER';
  const [entries, setEntries] = useState<WorkLog[]>([]);
  const [tasks, setTasks] = useState<StaffTask[]>([]);
  const [editing, setEditing] = useState<WorkLog | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    try { setEntries(await api<WorkLog[]>('/work-logs')); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load work logs.'); }
  }, []);

  useEffect(() => {
    if (role !== 'TEAM_MEMBER' && role !== 'ADMIN') return;
    void load();
    if (role === 'TEAM_MEMBER') void api<StaffTask[]>('/staff-tasks').then(setTasks).catch(() => {});
  }, [role, load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setFormError('');
    try {
      await api(editing ? `/work-logs/${editing.id}` : '/work-logs', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({ workDate: fields.workDate, summary: fields.summary, taskId: fields.taskId || undefined,
          hours: fields.hours ? Number(fields.hours) : undefined }),
      });
      setOpen(false); setEditing(null); await load();
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : 'Could not save the entry.'); }
    finally { setBusy(false); }
  }

  async function remove(entry: WorkLog) {
    if (!window.confirm('Delete this work log entry?')) return;
    setBusy(true); setError('');
    try { await api(`/work-logs/${entry.id}`, { method: 'DELETE' }); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not delete the entry.'); }
    finally { setBusy(false); }
  }

  return <AppShell><div className="mx-auto max-w-[1100px] px-5 py-8 md:px-9">
    <header className="mb-7 flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-3xl font-extrabold">{isStaff ? 'Daily work log' : 'Staff work logs'}</h1><p className="mt-1 text-sm text-slate-600">{isStaff ? 'Record what you worked on each day.' : 'Review daily work recorded by your team.'}</p></div>
      {isStaff && <button type="button" className="btn btn-primary" onClick={() => { setEditing(null); setFormError(''); setOpen(true); }}><Plus size={16}/> Add entry</button>}
    </header>
    {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {open && isStaff && <section className="panel mb-6 p-5"><h2 className="mb-4 text-lg font-extrabold">{editing ? 'Edit work log' : 'New work log entry'}</h2>
      <form className="space-y-4" onSubmit={save}>
        <div className="grid gap-4 sm:grid-cols-3">
          <label><span className="label">Work date</span><input className="field" name="workDate" type="date" required max={today()} defaultValue={editing?.workDate.slice(0, 10) ?? today()}/></label>
          <label><span className="label">Hours (optional)</span><input className="field" name="hours" type="number" min="0.25" max="24" step="0.25" defaultValue={editing?.hours ?? ''}/></label>
          <label><span className="label">Related task (optional)</span><select className="field" name="taskId" defaultValue={editing?.task?.id ?? ''}><option value="">General work</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
        </div>
        <label className="block"><span className="label">Work completed</span><textarea className="field" name="summary" rows={4} required maxLength={3000} placeholder="Describe what you worked on today" defaultValue={editing?.summary ?? ''}/></label>
        {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-light" disabled={busy} onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save entry'}</button></div>
      </form>
    </section>}
    <section className="panel overflow-hidden"><h2 className="border-b border-slate-100 p-5 text-lg font-extrabold">Entries</h2>
      {!entries.length ? <p className="p-6 text-sm text-slate-600">No work log entries yet.</p> : <ul className="divide-y divide-slate-100">{entries.map(entry => <li key={entry.id} className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="font-bold">{new Date(entry.workDate).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })}{!isStaff && <span className="ml-2 text-sm font-medium text-slate-600">· {entry.user.name}</span>}</div>
          <div className="mt-1 text-xs text-slate-600">{entry.hours ? `${entry.hours} hours` : 'Hours not recorded'}{entry.task && <> · <Link href={`/tasks?task=${encodeURIComponent(entry.task.id)}`} className="text-brand underline">{entry.task.title}</Link></>}</div></div>
          {isStaff && <div className="flex gap-2"><button type="button" aria-label="Edit entry" className="btn btn-light" onClick={() => { setEditing(entry); setFormError(''); setOpen(true); }}><Pencil size={15}/></button><button type="button" aria-label="Delete entry" className="btn btn-light" disabled={busy} onClick={() => void remove(entry)}><Trash2 size={15}/></button></div>}</div>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{entry.summary}</p>
      </li>)}</ul>}
    </section>
  </div></AppShell>;
}
