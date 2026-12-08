"use client";

import { useEffect, useState, type FormEvent } from 'react';
import AppShell from '@/components/app-shell';
import { api } from '@/lib/api';
import { useUserRole } from '@/lib/use-user-role';

type MediaCompany = {
  id: string;
  name: string;
  legalName: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  description: string | null;
};

export default function Settings() {
  const role = useUserRole();
  const [profile, setProfile] = useState<MediaCompany | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (role !== 'ADMIN') return;
    const controller = new AbortController();
    api<MediaCompany>('/media-company', { signal: controller.signal })
      .then(setProfile)
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [role]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      const updated = await api<MediaCompany>('/media-company', {
        method: 'PUT',
        body: JSON.stringify(Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''))),
      });
      setProfile(updated);
      window.dispatchEvent(new CustomEvent('media-company-updated', { detail: updated }));
      setMessage('Media company profile saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the profile.');
    } finally {
      setSaving(false);
    }
  }

  return <AppShell><div className="mx-auto max-w-[1000px] px-5 py-8 md:px-9">
    <h1 className="text-3xl font-extrabold">Settings</h1>
    <p className="mb-7 mt-1 text-sm text-slate-600">Manage your media company details.</p>
    {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{message}</p>}
    {!profile ? !error && <p className="panel p-5 text-sm text-slate-600">Loading company profile…</p> :
      <section className="panel p-5 sm:p-7">
        <h2 className="mb-1 text-xl font-extrabold">Media company profile</h2>
        <p className="mb-6 text-sm text-slate-600">The company name also appears in the sidebar.</p>
        <form onSubmit={save} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Company name</span><input className="field" name="name" required maxLength={100} defaultValue={profile.name}/></label>
            <label className="block"><span className="label">Legal name</span><input className="field" name="legalName" maxLength={160} defaultValue={profile.legalName ?? ''}/></label>
            <label className="block"><span className="label">Contact email</span><input className="field" name="email" type="email" maxLength={254} defaultValue={profile.email ?? ''}/></label>
            <label className="block"><span className="label">Phone</span><input className="field" name="phone" type="tel" maxLength={30} defaultValue={profile.phone ?? ''}/></label>
            <label className="block sm:col-span-2"><span className="label">Website</span><input className="field" name="website" type="url" placeholder="https://example.com" maxLength={500} defaultValue={profile.website ?? ''}/></label>
          </div>
          <label className="block"><span className="label">Address</span><textarea className="field" name="address" rows={3} maxLength={1000} defaultValue={profile.address ?? ''}/></label>
          <label className="block"><span className="label">About the company</span><textarea className="field" name="description" rows={4} maxLength={2000} defaultValue={profile.description ?? ''}/></label>
          <button disabled={saving} className="btn btn-primary disabled:opacity-50">{saving ? 'Saving…' : 'Save company profile'}</button>
        </form>
      </section>}
  </div></AppShell>;
}
