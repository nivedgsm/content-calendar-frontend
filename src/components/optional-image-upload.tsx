"use client";

import { useState } from 'react';
import { api } from '@/lib/api';

const maxBytes = 2 * 1024 * 1024;
const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);

export default function OptionalImageUpload({ label, url, endpoint, onSaved }: {
  label: string; url: string | null; endpoint: string; onSaved: (url: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function upload(file?: File) {
    if (!file) return;
    if (!allowed.has(file.type)) { setError('Choose a JPEG, PNG, or WebP image.'); return; }
    if (file.size > maxBytes) { setError('Choose an image smaller than 2 MB.'); return; }
    setBusy(true); setError('');
    try {
      const body = new FormData(); body.set('image', file);
      const result = await api<{ logoUrl?: string | null; avatarUrl?: string | null }>(endpoint, { method: 'POST', body });
      onSaved(result.logoUrl ?? result.avatarUrl ?? null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not upload image.'); }
    finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true); setError('');
    try { await api(endpoint, { method: 'DELETE' }); onSaved(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not remove image.'); }
    finally { setBusy(false); }
  }

  return <div className="flex flex-wrap items-center gap-3">
    {url ? <img src={url} alt={label} className="h-14 w-14 rounded-xl object-cover"/> : <div className="grid h-14 w-14 place-items-center rounded-xl bg-slate-100 text-xs text-slate-500">No image</div>}
    <div><label className="btn btn-light cursor-pointer"><span>{busy ? 'Working…' : url ? `Change ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}</span><input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={event => { void upload(event.target.files?.[0]); event.target.value = ''; }}/></label>
      {url && <button type="button" className="ml-2 text-xs font-bold text-red-700" disabled={busy} onClick={() => void remove()}>Remove</button>}
      <p className="mt-1 text-xs text-slate-500">Optional · JPEG, PNG, or WebP · max 2 MB</p>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  </div>;
}
