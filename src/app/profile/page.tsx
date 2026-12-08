"use client";

import { useEffect, useState, type FormEvent } from 'react';
import AppShell from '@/components/app-shell';
import OptionalImageUpload from '@/components/optional-image-upload';
import { api } from '@/lib/api';
import { departments } from '@/lib/staff-tasks';
import { useUserRole } from '@/lib/use-user-role';

type Profile = { id: string; name: string; email: string; designation: string | null; department: keyof typeof departments | null; phone: string | null; joinedDate: string | null; avatarUrl: string | null; client: { name: string; logoUrl: string | null } | null };

export default function ProfilePage() {
  const role = useUserRole();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role !== 'TEAM_MEMBER' && role !== 'CLIENT') return;
    api<Profile>('/account-profile').then(setProfile).catch(cause => setError(cause.message));
  }, [role]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const data = Object.fromEntries(new FormData(event.currentTarget));
      const updated = await api<Profile>('/account-profile', { method: 'PUT', body: JSON.stringify(data) });
      setProfile(updated);
      const session = JSON.parse(sessionStorage.getItem('cf_user') || '{}');
      sessionStorage.setItem('cf_user', JSON.stringify({ ...session, name: updated.name }));
      window.dispatchEvent(new CustomEvent('account-profile-updated', { detail: updated }));
      setMessage('Profile saved.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save profile.'); }
    finally { setBusy(false); }
  }

  return <AppShell><div className="mx-auto max-w-[900px] px-5 py-8 md:px-9">
    <h1 className="text-3xl font-extrabold">Profile settings</h1><p className="mb-7 mt-1 text-sm text-slate-600">Your login details and contact information.</p>
    {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{message}</p>}
    {!profile ? !error && <p className="panel p-5 text-sm text-slate-600">Loading profile…</p> : <section className="panel p-5 sm:p-7">
      {role === 'TEAM_MEMBER' && <div className="mb-6"><OptionalImageUpload label="Profile photo" url={profile.avatarUrl} endpoint="/profile-images/me" onSaved={avatarUrl => { const updated = { ...profile, avatarUrl }; setProfile(updated); window.dispatchEvent(new CustomEvent('account-profile-updated', { detail: updated })); }}/></div>}
      {role === 'CLIENT' && profile.client?.logoUrl && <img src={profile.client.logoUrl} alt={`${profile.client.name} logo`} className="mb-6 h-16 w-16 rounded-xl object-cover"/>}
      <form onSubmit={save} className="space-y-5"><div className="grid gap-4 sm:grid-cols-2">
        <label><span className="label">Full name</span><input className="field" name="name" required maxLength={100} defaultValue={profile.name}/></label>
        <label><span className="label">Phone</span><input className="field" name="phone" type="tel" maxLength={30} defaultValue={profile.phone ?? ''}/></label>
      </div><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></form>
      <dl className="mt-7 grid gap-4 border-t border-slate-100 pt-6 text-sm sm:grid-cols-2">
        <div><dt className="label">Login email</dt><dd>{profile.email}</dd></div>
        {role === 'CLIENT' ? <div><dt className="label">Client</dt><dd>{profile.client?.name || 'Not set'}</dd></div> : <>
          <div><dt className="label">Designation</dt><dd>{profile.designation || 'Not set'}</dd></div>
          <div><dt className="label">Department</dt><dd>{profile.department ? departments[profile.department] : 'Not set'}</dd></div>
          <div><dt className="label">Joined date</dt><dd>{profile.joinedDate ? new Date(profile.joinedDate).toLocaleDateString('en-IN', { timeZone: 'UTC', dateStyle: 'medium' }) : 'Not set'}</dd></div>
        </>}
      </dl><p className="mt-5 text-xs text-slate-500">Ask your media company admin to update your login email{role === 'TEAM_MEMBER' ? ', designation, department, or joining date' : ''}.</p>
    </section>}
  </div></AppShell>;
}
