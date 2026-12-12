"use client";
import LoadingSkeleton from '@/components/loading-skeleton';


import { useEffect, useState, type FormEvent } from 'react';
import Modal from '@/components/modal';
import OptionalImageUpload from '@/components/optional-image-upload';
import { api } from '@/lib/api';
import { useUserRole } from '@/lib/use-user-role';
import { type StaffAccount } from '@/lib/staff-tasks';
import { departmentChoices, departments } from '@/lib/staff-tasks';
import { StaffAccountForm } from '../tasks/task-forms';
import { Trash2 } from 'lucide-react';

export default function EmployeesPage() {
  const role = useUserRole();
  const [people, setPeople] = useState<StaffAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [reset, setReset] = useState<StaffAccount | null>(null);
  const [editing, setEditing] = useState<StaffAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function load() {
    try { setPeople((await api<StaffAccount[]>('/staff-tasks/assignees')).filter(person => person.role === 'TEAM_MEMBER')); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load employees.'); } finally { setLoading(false); }
  }
  useEffect(() => { if (role === 'ADMIN') void load(); }, [role]);

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reset) return;
    setBusy(true);
    setError('');
    const password = String(new FormData(event.currentTarget).get('password'));
    try {
      await api('/staff-tasks/assignees/' + reset.id + '/password', { method: 'PATCH', body: JSON.stringify({ password }) });
      setMessage('Password changed for ' + reset.name + '. Share the new password securely.');
      setReset(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not reset password.'); }
    finally { setBusy(false); }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError('');
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      const updated = await api<StaffAccount>('/staff-tasks/assignees/' + editing.id, {
        method: 'PATCH', body: JSON.stringify({ ...values, department: values.department || undefined, joinedDate: values.joinedDate || undefined }),
      });
      setPeople(current => current.map(person => person.id === updated.id ? updated : person));
      setEditing(null);
      setMessage('Employee details saved.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save employee details.'); }
    finally { setBusy(false); }
  }

  async function removeEmployee(person: StaffAccount) {
    if (!window.confirm(`Remove ${person.name}'s staff login? They will lose access and can no longer receive new tasks. Their past work remains in the records.`)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await api(`/staff-tasks/assignees/${person.id}`, { method: 'DELETE' });
      setPeople(current => current.filter(item => item.id !== person.id));
      setMessage(`${person.name}'s staff login was removed.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not remove employee.'); }
    finally { setBusy(false); }
  }

  if (loading) return <LoadingSkeleton />;
  return <><div className="mx-auto max-w-[1100px] px-5 py-8 md:px-9">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl font-extrabold">Employees</h1><p className="mt-1 text-sm text-slate-600">Staff login accounts for your media company.</p></div><button className="btn btn-primary" onClick={() => setAdding(true)}>Add employee</button></header>
    {message && <p role="status" className="mb-4 text-sm text-green-700">{message}</p>}
    {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
    <section className="panel divide-y divide-slate-100">{!people.length && <p className="p-5 text-sm text-slate-600">No employee accounts yet.</p>}{people.map(person => <div key={person.id} className="flex flex-wrap items-center justify-between gap-3 p-5"><div><div className="font-bold">{person.name}</div><div className="text-sm text-slate-600">{person.email}</div><div className="mt-1 text-xs text-slate-500">{person.designation || 'Designation not set'} · {person.department ? departments[person.department] : 'Department not set'} · {person.phone || 'Phone not set'}</div><div className="mt-1 text-xs text-slate-500">Joined {person.joinedDate ? new Date(person.joinedDate).toLocaleDateString('en-IN') : 'date not set'}</div></div><OptionalImageUpload label="Staff photo" url={person.avatarUrl ?? null} endpoint={`/profile-images/staff/${person.id}`} onSaved={avatarUrl => setPeople(current => current.map(item => item.id === person.id ? { ...item, avatarUrl } : item))}/><div className="flex flex-wrap gap-2"><button className="btn btn-light" onClick={() => { setError(''); setEditing(person); }}>Edit details</button><button className="btn btn-light" onClick={() => { setError(''); setReset(person); }}>Change password</button><button type="button" className="btn btn-light text-red-700" disabled={busy} onClick={() => void removeEmployee(person)}><Trash2 size={15}/> Delete staff</button></div></div>)}</section>
    {adding && <StaffAccountForm onClose={() => setAdding(false)} onSaved={person => { setPeople(current => [...current, person]); setAdding(false); setMessage('Employee login created for ' + person.name + '.'); }}/ >}
    {editing && <Modal title={'Edit employee · ' + editing.name} onClose={() => setEditing(null)}><form onSubmit={saveProfile} className="space-y-4"><label className="block"><span className="label">Full name</span><input name="name" required maxLength={100} defaultValue={editing.name} className="field"/></label><label className="block"><span className="label">Login email / Gmail</span><input name="email" type="email" required defaultValue={editing.email} className="field"/></label><div className="grid gap-4 sm:grid-cols-2"><label><span className="label">Designation</span><input name="designation" maxLength={120} defaultValue={editing.designation ?? ''} className="field"/></label><label><span className="label">Department</span><select name="department" defaultValue={editing.department ?? ''} className="field"><option value="">Choose department</option>{Object.entries(departmentChoices).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label><label><span className="label">Phone</span><input name="phone" type="tel" maxLength={30} defaultValue={editing.phone ?? ''} className="field"/></label><label><span className="label">Joined date</span><input name="joinedDate" type="date" defaultValue={editing.joinedDate?.slice(0, 10)} className="field"/></label></div>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save employee'}</button></form></Modal>}
    {reset && <Modal title={'Change password · ' + reset.name} onClose={() => setReset(null)}><form onSubmit={savePassword} className="space-y-4"><p className="text-sm text-slate-600">Set a new password and share it securely with the employee.</p><label className="block"><span className="label">New password</span><input name="password" type="password" minLength={8} maxLength={72} required className="field" autoComplete="new-password"/></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Change password'}</button></form></Modal>}
  </div></>;
}
