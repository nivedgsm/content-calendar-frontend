"use client";

import { useEffect, useState, type FormEvent } from 'react';
import Modal from '@/components/modal';
import SearchSelect from '@/components/search-select';
import { api } from '@/lib/api';
import { departmentChoices, maxTaskAttachmentBytes, priorities, statuses, taskTypes, type StaffAccount, type StaffTask } from '@/lib/staff-tasks';

export function TaskOptions({ options }: { options: Record<string, string> }) {
  return <>{Object.entries(options).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</>;
}

function localDeadline(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function TaskForm({ task, onSaved, onClose }: {
  task?: StaffTask;
  onSaved: (task: StaffTask) => void;
  onClose: () => void;
}) {
  const [assignees, setAssignees] = useState<StaffAccount[] | null>(null);
  const [assigneeId, setAssigneeId] = useState(task?.assignee?.id ?? '');
  const [listError, setListError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [materials, setMaterials] = useState<File[]>([]);
  const [savedTask, setSavedTask] = useState<StaffTask | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api<StaffAccount[]>('/staff-tasks/assignees', { signal: controller.signal })
      .then(people => setAssignees(people.filter(person => person.role === 'TEAM_MEMBER')))
      .catch(cause => { if (!controller.signal.aborted) setListError(cause.message); });
    return () => controller.abort();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    delete fields.materials;
    setError('');
    if (materials.some(file => file.size > maxTaskAttachmentBytes)) {
      setError('Each material must be 4 MB or smaller.');
      return;
    }
    setBusy(true);
    let persisted = savedTask;
    try {
      const localTime = String(fields.deadline);
      const deadline = !localTime ? null : task?.deadline && localDeadline(task.deadline) === localTime
        ? task.deadline : new Date(localTime).toISOString();
      const allottedLocal = String(fields.allottedAt);
      const allottedAt = task?.allottedAt && localDeadline(task.allottedAt) === allottedLocal ? task.allottedAt : new Date(allottedLocal).toISOString();
      let saved = savedTask;
      if (!saved) {
        saved = await api<StaffTask>(task ? '/staff-tasks/' + task.id : '/staff-tasks', {
          method: task ? 'PATCH' : 'POST',
          body: JSON.stringify({ ...fields, deadline, priority: fields.priority || null, allottedAt, referenceUrl: fields.referenceUrl || undefined, driveUrl: fields.driveUrl || undefined }),
        });
        setSavedTask(saved);
        persisted = saved;
      }
      for (const file of materials) {
        const upload = new FormData();
        upload.set('kind', 'REFERENCE');
        upload.set('fileName', file.name);
        upload.set('file', file);
        saved = await api<StaffTask>('/staff-tasks/' + saved.id + '/attachments', { method: 'POST', body: upload });
        setMaterials(current => current.filter(item => item !== file));
      }
      onSaved(saved);
    } catch (cause) {
      setError((persisted ? 'Task saved, but a material could not be uploaded. Retry to upload the remaining files. ' : '') +
        (cause instanceof Error ? cause.message : 'Could not save the task.'));
    } finally {
      setBusy(false);
    }
  }

  return <Modal title={task ? 'Edit task' : 'New task'} onClose={() => { if (!busy) onClose(); }}>
    <form className="space-y-4" onSubmit={save}>
      <label className="block">
        <span className="label">Task title</span>
        <input name="title" className="field" required maxLength={160} defaultValue={task?.title}/>
      </label>
      <label className="block">
        <span className="label">Task description (optional)</span>
        <textarea name="description" className="field" maxLength={5000} rows={4} defaultValue={task?.description}/>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <span className="label">Assigned to</span>
          {assignees ? <SearchSelect label="Search employees" name="assigneeId" options={assignees} value={assigneeId} onChange={setAssigneeId} required />
            : <p className="text-sm text-slate-500">{listError || 'Loading staff members…'}</p>}
        </div>
        <label>
          <span className="label">Department</span>
          <select name="department" className="field" defaultValue={task?.department ?? ''} required>
            <option value="" disabled>Choose a department</option>
            <TaskOptions options={departmentChoices}/>
          </select>
        </label>
        <label>
          <span className="label">Priority (optional)</span>
          <select name="priority" className="field" defaultValue={task?.priority ?? ''}><option value="">No priority</option><TaskOptions options={priorities}/></select>
        </label>
        <label>
          <span className="label">Type</span>
          <select name="type" className="field" defaultValue={task?.type ?? ''} required>
            <option value="" disabled>Choose a task type</option>
            <TaskOptions options={taskTypes}/>
          </select>
        </label>
        <label className="min-w-0">
          <span className="label">Task allotted (local time)</span>
          <input name="allottedAt" type="datetime-local" className="field" required defaultValue={task?.allottedAt ? localDeadline(task.allottedAt) : localDeadline(new Date().toISOString())}/>
        </label>
        <label className="min-w-0">
          <span className="label">Deadline (optional, local time)</span>
          <input name="deadline" type="datetime-local" className="field" defaultValue={task?.deadline ? localDeadline(task.deadline) : undefined}/>
        </label>
      </div>
      <label className="block"><span className="label">Reference link</span><input name="referenceUrl" type="url" className="field" placeholder="https://…" defaultValue={task?.referenceUrl ?? ''}/></label>
      <label className="block"><span className="label">Google Drive upload link</span><input name="driveUrl" type="url" className="field" placeholder="https://drive.google.com/…" defaultValue={task?.driveUrl ?? ''}/></label>
      <label className="block"><span className="label">Optional task materials</span><input name="materials" type="file" multiple className="field" disabled={busy} onChange={event => setMaterials(Array.from(event.target.files ?? []))}/><span className="mt-1 block text-xs text-slate-500">Documents for the assignee. Up to {maxTaskAttachmentBytes / 1024 / 1024} MB per file.</span></label>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-light" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary disabled:opacity-50" disabled={busy || !assignees?.length}>
          {busy ? 'Saving…' : task ? 'Save changes' : 'Create task'}
        </button>
      </div>
    </form>
  </Modal>;
}

export function StaffAccountForm({ onSaved, onClose }: { onSaved: (account: StaffAccount) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    try {
      const account = await api<StaffAccount>('/staff-tasks/assignees', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries([...new FormData(form)].filter(([, value]) => value !== ''))),
      });
      form.reset();
      onSaved(account);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the staff login.');
    } finally {
      setBusy(false);
    }
  }

  return <Modal title="Add staff login" onClose={() => { if (!busy) onClose(); }}>
    <p className="mb-5 text-sm text-slate-600">Staff sign in with this email and password on the regular sign-in page. Share their sign-in details securely.</p>
    <form className="space-y-4" onSubmit={save}>
      <label className="block">
        <span className="label">Staff name</span>
        <input name="name" className="field" required maxLength={100}/>
      </label>
      <label className="block">
        <span className="label">Email address</span>
        <input name="email" type="email" className="field" required maxLength={254}/>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className="label">Designation</span><input name="designation" className="field" maxLength={120} placeholder="Video editor"/></label>
        <label><span className="label">Department</span><select name="department" className="field"><option value="">Choose department</option><TaskOptions options={departmentChoices}/></select></label>
        <label><span className="label">Phone</span><input name="phone" type="tel" className="field" maxLength={30}/></label>
        <label><span className="label">Joined date</span><input name="joinedDate" type="date" className="field"/></label>
      </div>
      <label className="block">
        <span className="label">Password</span>
        <input name="password" type="password" autoComplete="new-password" className="field" required minLength={8} maxLength={72}/>
        <span className="mt-1 block text-xs text-slate-500">Use at least 8 characters.</span>
      </label>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-light" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary disabled:opacity-50" disabled={busy}>{busy ? 'Creating…' : 'Create staff login'}</button>
      </div>
    </form>
  </Modal>;
}
