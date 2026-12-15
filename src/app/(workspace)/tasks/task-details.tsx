"use client";

import { Download, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import Modal from '@/components/modal';
import { api, apiBlob } from '@/lib/api';
import { useUserRole } from '@/lib/use-user-role';
import {
  departments, priorities, statuses, taskDateTime, taskTypes,
  type StaffTask, type TaskDetail,
} from '@/lib/staff-tasks';
import { TaskOptions } from './task-forms';

export default function TaskDetails({ id, onUpdate, onClose, onEdit, onDeleted }: {
  id: string;
  onUpdate: (task: StaffTask) => void;
  onClose: () => void;
  onEdit?: (task: StaffTask) => void;
  onDeleted?: (id: string) => void;
}) {
  const [task, setTask] = useState<TaskDetail | null>(null);
  const role = useUserRole();
  const [status, setStatus] = useState<StaffTask['status']>('NOT_STARTED');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const path = '/staff-tasks/' + id;

  useEffect(() => {
    const controller = new AbortController();
    api<TaskDetail>(path, { signal: controller.signal })
      .then(data => { setTask(data); setStatus(data.status); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [path]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not finish the request.');
    } finally {
      setBusy(false);
    }
  }

  function applyUpdate(updated: TaskDetail) {
    setTask(updated);
    onUpdate(updated);
  }

  function saveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const updated = await api<TaskDetail>(path + '/status', { method: 'PATCH', body: JSON.stringify({ status }) });
      applyUpdate(updated);
      setStatus(updated.status);
    });
  }

  function postComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const text = String(new FormData(form).get('text') ?? '').trim();
    if (!text) {
      setError('Enter a comment.');
      return;
    }
    void run(async () => {
      applyUpdate(await api<TaskDetail>(path + '/comments', { method: 'POST', body: JSON.stringify({ text }) }));
      form.reset();
    });
  }

  function downloadMaterial(attachmentId: string, fileName: string) {
    void run(async () => {
      const blob = await apiBlob(`${path}/attachments/${attachmentId}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  function deleteTask() {
    if (!task || !window.confirm(`Delete "${task.title}"? Its comments and uploaded materials will also be removed.`)) return;
    void run(async () => {
      await api(path, { method: 'DELETE' });
      onDeleted?.(id);
      onClose();
    });
  }

  return <Modal title={task?.title ?? 'Task details'} onClose={() => { if (!busy) onClose(); }}>
    {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {!task && !error && <p role="status" className="text-sm text-slate-600">Loading task…</p>}
    {task && <div className="space-y-5">
      {task.description && <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{task.description}</p>}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
        <div><dt className="label">Assigned to</dt><dd>{task.assignee?.name ?? 'Unassigned'}</dd></div>
        <div><dt className="label">Department</dt><dd>{task.department ? departments[task.department] : 'No department'}</dd></div>
        <div><dt className="label">Priority</dt><dd>{task.priority ? priorities[task.priority] : 'No priority'}</dd></div>
        <div><dt className="label">Type</dt><dd>{task.type ? taskTypes[task.type] : 'No task type'}</dd></div>
        <div className="col-span-2"><dt className="label">Deadline</dt><dd>{task.deadline ? <time dateTime={task.deadline}>{taskDateTime.format(new Date(task.deadline))}</time> : <span>No deadline</span>}</dd></div>
        <div className="col-span-2"><dt className="label">Allotted</dt><dd>{task.allottedAt ? taskDateTime.format(new Date(task.allottedAt)) : '—'}</dd></div>
      </dl>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {role === 'TEAM_MEMBER' ? <form onSubmit={saveStatus} className="flex flex-wrap items-end gap-2">
          <label>
            <span className="label">Status</span>
            <select className="field" value={status} disabled={busy} onChange={event => setStatus(event.target.value as StaffTask['status'])}>
              <TaskOptions options={statuses}/>
            </select>
          </label>
          <button className="btn btn-primary disabled:opacity-50" disabled={busy || status === task.status}>Update status</button>
        </form> : <div className="text-sm font-bold">Status: {statuses[task.status]}</div>}
        {onEdit && <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-light" disabled={busy} onClick={() => onEdit(task)}><Pencil size={15}/> Edit task</button>
          {onDeleted && <button type="button" className="btn btn-light text-red-700 disabled:opacity-50" disabled={busy} onClick={deleteTask}><Trash2 size={15}/> Delete task</button>}
        </div>}
      </div>

      <section className="border-t border-slate-100 pt-4">
        <h3 className="mb-3 text-lg font-extrabold">Comments</h3>
        {task.comments.length > 0 ? <ul className="mb-4 space-y-2">{task.comments.map(comment => <li key={comment.id} className="rounded-lg bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="font-bold">{comment.author?.name ?? 'Former staff member'}</span>
            <time className="text-slate-600" dateTime={comment.createdAt}>{taskDateTime.format(new Date(comment.createdAt))}</time>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{comment.text}</p>
        </li>)}</ul> : <p className="mb-3 text-sm text-slate-600">No comments yet.</p>}
        <form onSubmit={postComment}>
          <label className="block">
            <span className="sr-only">New comment</span>
            <textarea name="text" className="field" placeholder="Write a comment…" required maxLength={3000} rows={2}/>
          </label>
          <button className="btn btn-light mt-2 disabled:opacity-50" disabled={busy}>Post comment</button>
        </form>
      </section>

      <section className="border-t border-slate-100 pt-4">
        <h3 className="mb-3 text-lg font-extrabold">Task materials</h3>
        {task.attachments.filter(item => item.kind === 'REFERENCE').length ? <ul className="space-y-2">{task.attachments.filter(item => item.kind === 'REFERENCE').map(item =>
          <li key={item.id}><button type="button" disabled={busy} onClick={() => downloadMaterial(item.id, item.fileName)} className="inline-flex items-center gap-2 text-sm font-bold text-brand underline disabled:opacity-50"><Download size={15}/>{item.fileName}</button></li>
        )}</ul> : <p className="text-sm text-slate-600">No materials uploaded.</p>}
      </section>

      <section className="border-t border-slate-100 pt-4">
        {task.referenceUrl ? <p className="text-sm"><a href={task.referenceUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-brand underline">Open reference link</a></p> : <p className="text-sm text-slate-600">No reference link provided.</p>}
        {task.driveUrl ? <p className="mt-3 text-sm"><a href={task.driveUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-brand underline">Open Google Drive upload location</a></p> : <p className="mt-3 text-sm text-slate-600">No Google Drive upload link provided.</p>}
      </section>
    </div>}
  </Modal>;
}
