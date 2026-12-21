"use client";
import { SkeletonRows } from '@/components/loading-skeleton';


import Link from 'next/link';
import { Bell, Contact, ExternalLink, Link2, LockKeyhole, Save } from 'lucide-react';
import styles from './settings.module.css';
import { useEffect, useState, type FormEvent } from 'react';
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

const tabs = [
  { label: 'Company Profile', icon: Contact },
  { label: 'Account & Security', icon: LockKeyhole },
  { label: 'Notifications', icon: Bell },
  { label: 'Integrations', icon: Link2 },
] as const;

export default function Settings() {
  const role = useUserRole();
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]['label']>('Company Profile');
  const [description, setDescription] = useState('');
  const [profile, setProfile] = useState<MediaCompany | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (role !== 'ADMIN') return;
    const controller = new AbortController();
    api<MediaCompany>('/media-company', { signal: controller.signal })
      .then(result => {
        if (controller.signal.aborted) return;
        setProfile(result);
        setDescription(result.description ?? '');
      })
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
      setDescription(updated.description ?? '');
      window.dispatchEvent(new CustomEvent('media-company-updated', { detail: updated }));
      setMessage('Media company profile saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the profile.');
    } finally {
      setSaving(false);
    }
  }

  const descriptionLimit = Math.max(250, profile?.description?.length ?? 0);
  const words = profile?.name.trim().split(/\s+/) ?? [];
  const initials = (words.length > 1 ? words.slice(0, 3).map(word => word[0]).join('') : words[0]?.slice(0, 3))?.toUpperCase();

  return <div className={styles.page}>
    <header>
      <p className={styles.eyebrow}>Settings</p>
      <h1>Company Settings</h1>
      <p>Manage your media company details, profile and preferences.</p>
    </header>
    <nav className={styles.tabs} aria-label="Settings sections">
      {tabs.map(({ label, icon: Icon }) => <button type="button" key={label} aria-pressed={activeTab === label}
        onClick={() => setActiveTab(label)}><Icon size={16} aria-hidden="true" />{label}</button>)}
    </nav>

    <div hidden={activeTab !== 'Company Profile'}>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{message}</p>}
      {!profile ? !error && <SkeletonRows label="Loading company profile" /> :
        <section className={styles.panel} aria-labelledby="company-profile-heading">
          <div className={styles.panelHeader}>
            <span className={styles.mark} aria-hidden="true">{initials}</span>
            <div><h2 id="company-profile-heading">Company Profile</h2>
              <p>Update your media company’s public and internal details.</p></div>
          </div>
          <form key={profile.id} onSubmit={save} className={styles.form}>
            <label>Company name <span className={styles.required}>*</span><input name="name" required maxLength={100} defaultValue={profile.name} /></label>
            <label>Legal name<input name="legalName" maxLength={160} defaultValue={profile.legalName ?? ''} /></label>
            <label>Contact email<input name="email" type="email" maxLength={254} defaultValue={profile.email ?? ''} /></label>
            <label>Phone<input name="phone" type="tel" maxLength={30} defaultValue={profile.phone ?? ''} /></label>
            <label className={styles.full}>Website
              <span className={styles.website}><ExternalLink size={15} aria-hidden="true" />
                <input name="website" type="url" placeholder="https://example.com" maxLength={500} defaultValue={profile.website ?? ''} />
              </span>
            </label>
            <label className={styles.full}>Address<textarea name="address" rows={2} maxLength={1000} defaultValue={profile.address ?? ''} /></label>
            <div className={styles.full}>
              <label>About the company<textarea name="description" rows={3} maxLength={descriptionLimit} value={description}
                onChange={event => setDescription(event.target.value)} aria-describedby="description-count" /></label>
              <p id="description-count" className={styles.count}>{description.length} / {descriptionLimit}</p>
            </div>
            <button disabled={saving} className={styles.save}><Save size={15} aria-hidden="true" />{saving ? 'Saving…' : 'Save Changes'}</button>
          </form>
        </section>}
    </div>

    {activeTab === 'Account & Security' && <section className={styles.panel}>
      <h2>Account &amp; Security</h2>
      <p>Manage staff logins, reset employee passwords and remove access from the employee directory.</p>
      <Link href="/employees" className={styles.panelLink}>Manage employee accounts</Link>
    </section>}
    {activeTab === 'Notifications' && <section className={styles.panel}>
      <h2>Notifications</h2>
      <p>Open the notification bell in the workspace header to view recent updates and mark them as read.</p>
    </section>}
    {activeTab === 'Integrations' && <section className={styles.panel}>
      <h2>Integrations</h2>
      <p>Connect your website’s contact form to the Leads inbox.</p>
      <Link href="/leads" className={styles.panelLink}>Open Leads for website form setup</Link>
    </section>}
  </div>;
}
