"use client";
import LoadingSkeleton from '@/components/loading-skeleton';


import { useEffect, useState, type FormEvent } from 'react';
import Modal from '@/components/modal';
import OptionalImageUpload from '@/components/optional-image-upload';
import { api, fmtDate } from '@/lib/api';
import { useUserRole } from '@/lib/use-user-role';
import { type StaffAccount } from '@/lib/staff-tasks';
import { departmentChoices, departments } from '@/lib/staff-tasks';
import { StaffAccountForm } from '../tasks/task-forms';
import { KeyRound, MoreVertical, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import styles from './employees.module.css';

export default function EmployeesPage() {
  const role = useUserRole();
  const [people, setPeople] = useState<StaffAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [reset, setReset] = useState<StaffAccount | null>(null);
  const [editing, setEditing] = useState<StaffAccount | null>(null);
  const [query, setQuery] = useState('');
  const [photoId, setPhotoId] = useState<string | null>(null);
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

  const search = query.trim().toLowerCase();
  const visible = people.filter(person => [
    person.name, person.email, person.designation, person.department && departments[person.department],
  ].some(value => value?.toLowerCase().includes(search)));
  const photoPerson = people.find(person => person.id === photoId);

  return <div className={styles.page}>
    <header className={styles.header}>
      <div>
        <p className={styles.eyebrow}>Team Management</p>
        <h1>Employees</h1>
        <p className={styles.subtitle}>Staff login accounts for your media company.</p>
      </div>
      <div className={styles.controls}>
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <input type="search" aria-label="Search employees" placeholder="Search employees..." value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <button type="button" className={styles.add} onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden="true" /> Add Employee
        </button>
      </div>
    </header>
    {message && <p role="status" className="mb-4 text-sm text-green-700">{message}</p>}
    {error && !editing && !reset && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
    <section className={styles.directory} aria-label="Employee directory">
      <table>
        <thead><tr>
          <th scope="col">Employee</th><th scope="col">Role &amp; Department</th>
          <th scope="col">Login Status</th><th scope="col">Actions</th>
        </tr></thead>
        <tbody>
          {!visible.length && <tr><td colSpan={4} className={styles.empty}>
            {people.length ? 'No employees match your search.' : 'No employee accounts yet.'}
          </td></tr>}
          {visible.map(person => <tr key={person.id}>
            <td>
              <div className={styles.employee}>
                <span className={styles.avatar} aria-hidden="true">
                  {person.avatarUrl ? <img src={person.avatarUrl} alt="" /> : person.name.trim().charAt(0).toUpperCase()}
                </span>
                <div><strong>{person.name}</strong><p>{person.email}</p>
                  <p>Joined — {person.joinedDate ? fmtDate(person.joinedDate) : 'Not set'}</p>
                </div>
              </div>
            </td>
            <td><span className={styles.designation}>{person.designation || 'Not set'}</span>
              <p className={styles.department}>{person.department ? departments[person.department] : 'Department not set'}</p>
            </td>
            <td><span className={styles.status}>Active</span></td>
            <td><div className={styles.rowActions}>
              <button type="button" className={styles.action} aria-label={'Edit ' + person.name} title="Edit employee" disabled={busy}
                onClick={() => { setError(''); setEditing(person); }}><Pencil size={15} /></button>
              <button type="button" className={styles.action} aria-label={'Change password for ' + person.name} title="Change password" disabled={busy}
                onClick={() => { setError(''); setReset(person); }}><KeyRound size={15} /></button>
              <button type="button" className={styles.action} aria-label={'Delete ' + person.name} title="Delete employee" disabled={busy}
                onClick={() => void removeEmployee(person)}><Trash2 size={15} /></button>
              <button type="button" className={styles.more} aria-label={'Manage photo for ' + person.name} title="Manage staff photo"
                onClick={() => setPhotoId(person.id)}><MoreVertical size={16} /></button>
            </div></td>
          </tr>)}
        </tbody>
      </table>
    </section>
    {photoPerson && <Modal title={'Staff photo · ' + photoPerson.name} onClose={() => setPhotoId(null)}>
      <OptionalImageUpload label="Staff photo" url={photoPerson.avatarUrl} endpoint={'/profile-images/staff/' + photoPerson.id}
        onSaved={avatarUrl => setPeople(current => current.map(person => person.id === photoPerson.id ? { ...person, avatarUrl } : person))} />
    </Modal>}
    {adding && <StaffAccountForm onClose={() => setAdding(false)} onSaved={person => { setPeople(current => [...current, person]); setAdding(false); setQuery(''); setMessage('Employee login created for ' + person.name + '.'); }}/>}
    {editing && <Modal title={'Edit employee · ' + editing.name} onClose={() => setEditing(null)}><form onSubmit={saveProfile} className="space-y-4"><label className="block"><span className="label">Full name</span><input name="name" required maxLength={100} defaultValue={editing.name} className="field"/></label><label className="block"><span className="label">Login email / Gmail</span><input name="email" type="email" required defaultValue={editing.email} className="field"/></label><div className="grid gap-4 sm:grid-cols-2"><label><span className="label">Designation</span><input name="designation" maxLength={120} defaultValue={editing.designation ?? ''} className="field"/></label><label><span className="label">Department</span><select name="department" defaultValue={editing.department ?? ''} className="field"><option value="">Choose department</option>{Object.entries(departmentChoices).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label><label><span className="label">Phone</span><input name="phone" type="tel" maxLength={30} defaultValue={editing.phone ?? ''} className="field"/></label><label><span className="label">Joined date</span><input name="joinedDate" type="date" defaultValue={editing.joinedDate?.slice(0, 10)} className="field"/></label></div>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save employee'}</button></form></Modal>}
    {reset && <Modal title={'Change password · ' + reset.name} onClose={() => setReset(null)}><form onSubmit={savePassword} className="space-y-4"><p className="text-sm text-slate-600">Set a new password and share it securely with the employee.</p><label className="block"><span className="label">New password</span><input name="password" type="password" minLength={8} maxLength={72} required className="field" autoComplete="new-password"/></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Change password'}</button></form></Modal>}
  </div>;
}
