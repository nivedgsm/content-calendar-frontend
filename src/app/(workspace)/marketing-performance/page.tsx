
"use client";
import SearchSelect from '@/components/search-select';

import LoadingSkeleton from '@/components/loading-skeleton';


import { useEffect, useMemo, useState } from 'react';
import Modal from '@/components/modal';
import { api, fmtDate, readSnapshot, refreshSnapshot } from '@/lib/api';
import { adSpendGstNotice, campaignDays, formatMarketingMetrics, marketingCurrency, marketingImageUrls, marketingPeriodSpend, marketingReportCsv, type MarketingActivity, type UploadedMarketingImage } from '@/lib/marketing-performance';
import { useUserRole } from '@/lib/use-user-role';
import { BarChart3, ChevronLeft, ChevronRight, Copy, Download, ImagePlus, Plus, Printer, Trash2, UploadCloud } from 'lucide-react';

const spendPeriods = [
  ['month', 'Monthly'],
  ['custom', 'Custom date range'],
  ['7', 'Last 7 days'],
  ['14', 'Last 14 days'],
  ['30', 'Last 30 days'],
  ['90', 'Last 90 days'],
  ['365', 'Last 365 days'],
];

const platforms = [
  ['META', 'Meta Ads'],
  ['GOOGLE', 'Google Ads'],
  ['TIKTOK', 'TikTok Ads'],
  ['LINKEDIN', 'LinkedIn Ads'],
  ['OTHER', 'Other'],
] as const;

const pad = (value: number) => String(value).padStart(2, '0');
const dateKey = (date: Date) => date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
const valueDateKey = (value: string) => dateKey(new Date(value));
const toLocalDateTime = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const toIso = (value: string) => value ? new Date(value).toISOString() : null;
const optionalNumber = (value: string) => value === '' ? null : Number(value);

const blank = (clientId = '') => ({
  clientId,
  creativeName: '',
  platform: 'META',
  uploadedAt: toLocalDateTime(new Date().toISOString()),
  spend: '0',
  spendBasis: 'total' as 'total' | 'daily',
  fixedDailySpend: null as string | null,
  location: '',
  showDailySpendToClient: true,
  totalImpressions: '',
  totalReach: '',
  totalResult: '',
  costPerResult: '',
  takenDownAt: '',
  notes: '',
});

const MAX_IMAGES_PER_SAVE = 10;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_SIZE_ERROR = 'Creative images must be 4 MB or smaller.';
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const emptyActivities: MarketingActivity[] = [];

type PendingImage = { file: File; uploaded?: UploadedMarketingImage };

function PendingImagePreview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const previewUrl = URL.createObjectURL(file);
    setUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [file]);
  return url ? <img src={url} alt="" className="w-16 h-16 rounded-lg object-cover bg-slate-100"/> : null;
}

export default function MarketingPerformance() {
  const role = useUserRole();
  const canManage = role === 'ADMIN' || role === 'TEAM_MEMBER';
  const [date, setDate] = useState(() => new Date());
  const [report, setReport] = useState<{ path: string; items: MarketingActivity[] } | null>(null);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [clientsError, setClientsError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [view, setView] = useState<'month' | 'list'>('month');
  const [spendPeriod, setSpendPeriod] = useState('month');
  const [customRange, setCustomRange] = useState<{ from: string; to: string } | null>(null);
  const [expandedDays, setExpandedDays] = useState<Set<string>>(() => new Set());
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<MarketingActivity | null>(null);
  const [duplicating, setDuplicating] = useState(false);
  const [selected, setSelected] = useState<MarketingActivity | null>(null);
  const [activeListOpen, setActiveListOpen] = useState(false);
  const [form, setForm] = useState(() => blank());
  const runDays = campaignDays(form.uploadedAt, form.takenDownAt, new Date());
  const calculatedSpend = form.spend !== '' && runDays > 0
    ? (form.spendBasis === 'daily' ? Number(form.spend) * runDays : Number(form.spend) / runDays).toFixed(2)
    : '';
  const totalInput = form.spendBasis === 'total' ? form.spend : calculatedSpend;
  const dailySpendPaused = form.fixedDailySpend !== null;
  const dailyInput = form.fixedDailySpend ?? (form.spendBasis === 'daily' ? form.spend : calculatedSpend);
  const [reportBusy, setReportBusy] = useState(false);
  const now = new Date();
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const month = date.getFullYear() + '-' + pad(date.getMonth() + 1);
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: offset + days > 35 ? 42 : 35 }, (_, index) => index - offset + 1);

  const clientQuery = canManage && filter ? '&clientId=' + encodeURIComponent(filter) : '';
  const monthly = spendPeriod === 'month';
  const custom = spendPeriod === 'custom';
  const nextMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);
  const range = customRange ?? { from: dateKey(first), to: dateKey(new Date(date.getFullYear(), date.getMonth() + 1, 0)) };
  const from = custom ? new Date(range.from + 'T00:00:00')
    : monthly ? first : new Date(now.getFullYear(), now.getMonth(), now.getDate() - Number(spendPeriod) + 1);
  const until = custom ? new Date(range.to + 'T00:00:00')
    : monthly ? nextMonth : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (custom) until.setDate(until.getDate() + 1);
  const lastDate = dateKey(new Date(until.getFullYear(), until.getMonth(), until.getDate() - 1));
  const activitiesPath = '/marketing-performance?start=' + encodeURIComponent(from.toISOString())
    + '&end=' + encodeURIComponent(until.toISOString()) + clientQuery;
  const hasReport = report?.path === activitiesPath;
  const items = hasReport ? report.items : emptyActivities;
  const periodSpend = (item: MarketingActivity) => marketingPeriodSpend(item, from, until, now);

  async function load(signal?: AbortSignal) {
    setLoading(true);
    setError('');
    try {
      const activities = await refreshSnapshot<MarketingActivity[]>(activitiesPath, signal);
      if (!signal?.aborted) setReport({ path: activitiesPath, items: activities });
    } catch (cause: any) {
      if (!signal?.aborted) setError(cause.message || 'Could not load marketing performance.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    if (!role) return;
    const controller = new AbortController();
    const previous = readSnapshot<MarketingActivity[]>(activitiesPath);
    if (previous !== undefined) setReport({ path: activitiesPath, items: previous });
    void load(controller.signal);
    return () => controller.abort();
  }, [activitiesPath, role]);

  useEffect(() => {
    if (!canManage) return;
    const controller = new AbortController();
    const { signal } = controller;
    api<{ id: string; name: string }[]>('/clients', { signal })
      .then(setClients)
      .catch(cause => { if (!signal.aborted) setClientsError(cause.message || 'Could not load clients.'); });
    return () => controller.abort();
  }, [canManage]);

  const totalSpend = items.reduce((total, item) => total + periodSpend(item), 0);

  const activeItems = useMemo(() => {
    const now = Date.now();
    return items.filter(item => new Date(item.uploadedAt).getTime() <= now
      && (!item.takenDownAt || new Date(item.takenDownAt).getTime() > now));
  }, [items]);
  const activeCount = activeItems.length;

  function eventsForDay(day: number) {
    const key = dateKey(new Date(date.getFullYear(), date.getMonth(), day));
    return items.flatMap(item => {
      const events = [];
      if (valueDateKey(item.uploadedAt) === key) events.push({ item, kind: 'uploaded' as const });
      if (item.takenDownAt && valueDateKey(item.takenDownAt) === key) events.push({ item, kind: 'taken-down' as const });
      return events;
    });
  }

  function startCreate(day?: string) {
    setEditing(null);
    const initialForm = blank(filter || clients[0]?.id || '');
    setForm(day ? { ...initialForm, uploadedAt: day + 'T' + initialForm.uploadedAt.slice(11) } : initialForm);
    setPendingImages([]);
    setError('');
    setEditorOpen(true);
  }

  function startEdit(item: MarketingActivity, copy = false) {
    setEditing(copy ? null : item);
    setDuplicating(copy);
    setForm({
      clientId: item.clientId,
      creativeName: copy ? item.creativeName.slice(0, 153) + ' (copy)' : item.creativeName,
      platform: item.platform || 'META',
      uploadedAt: toLocalDateTime(item.uploadedAt),
      spend: String(item.spendRupees ?? 0),
      spendBasis: 'total',
      fixedDailySpend: item.fixedDailySpendRupees == null ? null : Number(item.fixedDailySpendRupees).toFixed(2),
      location: item.location ?? '',
      showDailySpendToClient: item.showDailySpendToClient !== false,
      totalImpressions: String(item.totalImpressions ?? ''),
      totalReach: String(item.totalReach ?? ''),
      totalResult: item.totalResult ?? '',
      costPerResult: String(item.costPerResult ?? ''),
      takenDownAt: item.takenDownAt ? toLocalDateTime(item.takenDownAt) : '',
      notes: item.notes || '',
    });
    setPendingImages([]);
    setError('');
    setSelected(null);
    setEditorOpen(true);
  }

  async function duplicate(item: MarketingActivity) {
    setBusy(true);
    setError('');
    try {
      const files = await Promise.all(marketingImageUrls(item).map(async (url, index) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Could not download a creative image.');
        const blob = await response.blob();
        if (!IMAGE_TYPES.includes(blob.type) || !blob.size) throw new Error('A saved creative image has an unsupported format.');
        return new File([blob], 'Creative image ' + (index + 1), { type: blob.type });
      }));
      startEdit(item, true);
      setPendingImages(files.map(file => ({ file })));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not copy the ad.');
    } finally {
      setBusy(false);
    }
  }

  function closeEditor() {
    setEditorOpen(false);
    setDuplicating(false);
    setEditing(null);
    setPendingImages([]);
    setError('');
  }

  function openActivity(item: MarketingActivity) {
    if (canManage) startEdit(item);
    else setSelected(item);
  }

  async function uploadMarketingImage(file: File): Promise<UploadedMarketingImage> {
    const { url, fields } = await api<{ url: string; fields: Record<string, string> }>(
      '/marketing-performance/upload-signature', { method: 'POST' },
    );
    const body = new FormData();
    for (const [name, value] of Object.entries(fields)) body.append(name, value);
    body.append('file', file);
    const response = await fetch(url, { method: 'POST', body });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.secure_url || result.public_id !== fields.public_id) {
      throw new Error(result?.error?.message || 'Image storage could not complete the upload.');
    }
    return { imageUrl: result.secure_url, imagePublicId: result.public_id };
  }

  function selectImages(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length) return;
    if (pendingImages.length + files.length > MAX_IMAGES_PER_SAVE) {
      setError('Choose up to 10 new images per save.');
      return;
    }
    if (files.some(file => file.size > MAX_IMAGE_BYTES)) {
      setError(IMAGE_SIZE_ERROR);
      return;
    }
    if (files.some(file => !IMAGE_TYPES.includes(file.type) || file.size === 0)) {
      setError('Choose non-empty JPEG, PNG, WebP or GIF images.');
      return;
    }
    setError('');
    setPendingImages(previous => [...previous, ...files.map(file => ({ file }))]);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (pendingImages.some(({ file, uploaded }) => !uploaded && file.size > MAX_IMAGE_BYTES)) {
      setError(IMAGE_SIZE_ERROR);
      return;
    }
    if (pendingImages.length > MAX_IMAGES_PER_SAVE) {
      setError('Keep up to 10 images for this copy.');
      return;
    }
    if (form.spendBasis === 'daily' && runDays === 0) {
      setError('Enter a campaign date range with at least one day to calculate total spend.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const images: UploadedMarketingImage[] = [];
      for (const pending of pendingImages) {
        let uploaded = pending.uploaded;
        if (!uploaded) {
          try {
            uploaded = await uploadMarketingImage(pending.file);
          } catch (cause) {
            const detail = cause instanceof Error ? cause.message : 'Upload failed.';
            throw new Error(pending.file.name + ' — ' + detail);
          }
          const savedUpload = uploaded;
          setPendingImages(previous => previous.map(entry =>
            entry.file === pending.file ? { ...entry, uploaded: savedUpload } : entry,
          ));
        }
        images.push(uploaded);
      }

      const payload = {
        clientId: form.clientId,
        creativeName: form.creativeName.trim(),
        platform: form.platform,
        uploadedAt: toIso(form.uploadedAt),
        spendRupees: Number(totalInput),
        fixedDailySpendRupees: form.fixedDailySpend === null ? null : Number(form.fixedDailySpend),
        location: form.location.trim() || null,
        showDailySpendToClient: form.showDailySpendToClient,
        totalImpressions: optionalNumber(form.totalImpressions),
        totalReach: optionalNumber(form.totalReach),
        totalResult: form.totalResult.trim() || null,
        costPerResult: optionalNumber(form.costPerResult),
        takenDownAt: toIso(form.takenDownAt),
        images: images.length ? images : undefined,
        notes: form.notes.trim() || null,
      };

      await api(editing ? '/marketing-performance/' + editing.id : '/marketing-performance', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });

      closeEditor();
      await load();
    } catch (cause: any) {
      setError(cause.message || 'Could not save this creative.');
    } finally {
      setBusy(false);
    }
  }

  async function removeSavedImage(imageId: string) {
    if (!editing || busy || !window.confirm('Delete this saved image?')) return;
    setBusy(true);
    setError('');
    try {
      const updated = await api<MarketingActivity>(
        '/marketing-performance/' + editing.id + '/images/' + encodeURIComponent(imageId),
        { method: 'DELETE' },
      );
      setEditing(updated);
      setReport(previous => previous?.path === activitiesPath
        ? { ...previous, items: previous.items.map(item => item.id === updated.id ? updated : item) }
        : previous);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this image.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!editing || busy || !window.confirm('Delete this ad creative?')) return;
    setBusy(true);
    setError('');
    try {
      await api('/marketing-performance/' + editing.id, { method: 'DELETE' });
      closeEditor();
      await load();
    } catch (cause: any) {
      setError(cause.message || 'Could not delete this creative.');
    } finally {
      setBusy(false);
    }
  }

  async function downloadReport() {
    setReportBusy(true);
    setError('');
    try {
      const reportItems = await api<MarketingActivity[]>(activitiesPath);
      const csv = marketingReportCsv(reportItems, now, canManage, periodSpend);
      const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      const reportPeriod = custom ? range.from + '_to_' + range.to : monthly ? month : spendPeriod + '-days-' + dateKey(now);
      link.download = 'ad-performance-' + reportPeriod + '.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not download the report.');
    } finally {
      setReportBusy(false);
    }
  }

  const monthLabel = date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  if (loading && !report) return <LoadingSkeleton calendar={monthly && view === 'month'} />;

  const visibleList = items.slice().sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());

  return <>
    <div className="px-4 md:px-8 py-8 max-w-[1500px] mx-auto">
      <div className="flex flex-wrap justify-between gap-4 items-end mb-6 print-hide">
        <div>
          <div className="text-xs font-bold tracking-widest text-brand">PAID MEDIA</div>
          <h1 className="text-3xl font-extrabold mt-2">Ad performance</h1>
          <p className="text-sm text-slate-500 mt-1">Track creative uploads, spend and takedown dates.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Filter ad spend by period" className="field !w-auto !py-2" value={spendPeriod} onChange={event => setSpendPeriod(event.target.value)}>
            {spendPeriods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" className="btn btn-light" disabled={reportBusy || !hasReport} onClick={downloadReport}><Download size={15}/> {reportBusy ? 'Downloading…' : 'Download report (CSV)'}</button>
          <button className="btn btn-light" disabled={!hasReport} onClick={() => window.print()}><Printer size={15}/> Download PDF</button>
          {canManage && <button className="btn btn-primary" onClick={() => startCreate()}><Plus size={16}/> Add creative</button>}
        </div>
      </div>

      {custom && <form className="mb-5 flex flex-wrap items-end gap-2 print-hide" onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const from = String(values.get('from'));
        const to = String(values.get('to'));
        const endInput = event.currentTarget.elements.namedItem('to') as HTMLInputElement;
        if (to < from) {
          endInput.setCustomValidity('Choose a To date on or after the From date.');
          endInput.reportValidity();
          return;
        }
        setCustomRange({ from, to });
      }} onInput={event => {
        const endInput = event.currentTarget.elements.namedItem('to') as HTMLInputElement;
        endInput.setCustomValidity('');
      }}>
        <label><span className="label">From</span><input className="field" type="date" name="from" defaultValue={range.from} required/></label>
        <label><span className="label">To</span><input className="field" type="date" name="to" defaultValue={range.to} required/></label>
        <button type="submit" className="btn btn-light">Apply dates</button>
      </form>}

      <div className="grid sm:grid-cols-3 gap-3 mb-5">
        <div className="panel p-4"><div className="text-xs font-bold text-slate-500">Estimated ad spend</div><div className="text-2xl font-extrabold mt-2">{hasReport ? marketingCurrency.format(totalSpend) : '\u2014'}</div><div className="text-xs text-slate-500 mt-1">{dateKey(from)} to {lastDate}</div></div>
        <button type="button" className="panel p-4 text-left hover:border-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" onClick={() => setActiveListOpen(true)} disabled={!hasReport} aria-label={hasReport ? `Show ${activeCount} currently active ads` : undefined}><div className="text-xs font-bold text-slate-500">Currently active</div><div className="text-2xl font-extrabold mt-2">{hasReport ? activeCount : '\u2014'}</div><div className="mt-1 text-xs font-bold text-brand">View active ads</div></button>
        <div className="panel p-4"><div className="text-xs font-bold text-slate-500">Creatives in this period</div><div className="text-2xl font-extrabold mt-2">{hasReport ? items.length : '\u2014'}</div></div>
      </div>

      {/* {role === 'CLIENT' && <p className="mb-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">{adSpendGstNotice}</p>} */}

      {clientsError && <p role="alert" className="text-sm text-red-600 mb-4">{clientsError}</p>}
      {error && !editorOpen && <div role="alert" className="panel p-4 text-sm text-red-600 mb-5">{error}</div>}

      <section className="panel p-4 calendar-export-panel">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-4 calendar-toolbar">
          {monthly && <div className="calendar-month-controls flex items-center gap-3">
            <button aria-label="Previous month" className="btn btn-light !p-2" onClick={() => setDate(new Date(date.getFullYear(), date.getMonth() - 1, 1))}><ChevronLeft size={17}/></button>
            <h2 className="text-xl font-extrabold min-w-40">{monthLabel}</h2>
            <button aria-label="Next month" className="btn btn-light !p-2" onClick={() => setDate(new Date(date.getFullYear(), date.getMonth() + 1, 1))}><ChevronRight size={17}/></button>
            <button className="text-xs font-bold text-brand ml-1" onClick={() => setDate(new Date())}>Today</button>
          </div>}
          <div className="flex flex-wrap gap-2">
            {canManage && <SearchSelect label="Filter by client" emptyLabel="All clients" className="w-full sm:w-48" options={clients} value={filter} onChange={setFilter} />}
            {monthly && <select aria-label="Calendar view" className="field !w-auto !py-2 text-xs" value={view} onChange={event => setView(event.target.value as 'month' | 'list')}>
              <option value="month">Calendar</option>
              <option value="list">List</option>
            </select>}
          </div>
        </div>

        {monthly && view === 'month' ? <>
          <div className="calendar-scroll" role="region" aria-label="Monthly calendar" tabIndex={0}><div className="calendar-weekdays grid grid-cols-7 text-center text-[10px] uppercase tracking-widest font-extrabold text-slate-400 mb-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <div key={day}>{day}</div>)}
          </div>
          <div className="calendar-grid">
            {cells.map((day, index) => {
              const key = dateKey(new Date(date.getFullYear(), date.getMonth(), day));
              const expanded = expandedDays.has(key);
              const events = day >= 1 && day <= days ? eventsForDay(day) : [];
              return <div className={'calendar-cell ' + (canManage && day > 0 && day <= days ? 'cursor-pointer' : '')} key={index} onClick={event => {
                if (canManage && day > 0 && day <= days && !(event.target as HTMLElement).closest('button')) startCreate(key);
              }} style={{ background: day < 1 || day > days ? '#fafbfc' : 'white' }}>
                {day > 0 && day <= days && <>
                  <div className={'text-xs font-bold mb-2 ' + (dateKey(new Date()) === dateKey(new Date(date.getFullYear(), date.getMonth(), day)) ? 'text-brand' : '')}>{canManage ? <button type="button" className="hover:underline" aria-label={'Schedule ad for ' + key} onClick={() => startCreate(key)}>{day}</button> : day}</div>
                  <div className="space-y-1">
                    {(expanded ? events : events.slice(0, 3)).map(event => <button
                      key={event.item.id + event.kind}
                      onClick={() => openActivity(event.item)}
                      className="event-title rounded-md px-1.5 py-1 text-[10px] font-bold truncate w-full text-left"
                      style={{
                        background: event.kind === 'uploaded' ? '#16A34A18' : '#DC262618',
                        color: event.kind === 'uploaded' ? '#16A34A' : '#DC2626',
                      }}
                      title={
                        (event.kind === 'uploaded'
                          ? 'Creative uploaded: '
                          : 'Creative taken down: ') + event.item.creativeName
                      }
                    >
                      <span className="mr-1">
                        {event.kind === 'uploaded' ? 'Active' : 'Completed'}
                      </span>
                      {event.item.creativeName}
                    </button>)}
                    {events.length > 3 && <button
                      type="button"
                      aria-expanded={expanded}
                      className="text-xs font-semibold text-brand underline"
                      onClick={() => setExpandedDays(previous => {
                        const next = new Set(previous);
                        if (next.has(key)) next.delete(key);
                        else next.add(key);
                        return next;
                      })}
                    >{expanded ? 'Show less' : '+' + (events.length - 3) + ' more'}</button>}
                  </div>
                </>}
              </div>;
            })}
          </div>
          </div>
        </> : <div>
          {!loading && !error && visibleList.length === 0 && <div className="p-10 text-center text-sm text-slate-400">No ad activity for this period.</div>}
          {visibleList.map(item => {
            const [cover] = marketingImageUrls(item);
            return <button key={item.id} onClick={() => openActivity(item)} className="w-full text-left py-4 border-t border-slate-100 flex flex-wrap gap-4 items-center">
            {cover ? <img src={cover} alt="" className="w-16 h-16 object-cover rounded-xl bg-slate-100"/> : <div className="w-16 h-16 rounded-xl bg-slate-100 grid place-items-center text-slate-400"><ImagePlus size={20}/></div>}
            <div className="min-w-0 flex-1 basis-36 break-words">
              <div className="flex flex-wrap items-center gap-2"><b className="text-sm">{item.creativeName}</b><span className="badge bg-slate-100 text-slate-600">{platforms.find(platform => platform[0] === item.platform)?.[1] || item.platform}</span></div>
              <p className="text-xs text-slate-500 mt-1">{item.client?.name || 'Client'} · Uploaded {fmtDate(item.uploadedAt)}{new Date(item.uploadedAt) > now ? ' · Scheduled' : item.takenDownAt ? ' · Taken down ' + fmtDate(item.takenDownAt) : ' · Still active'}</p>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500">Total spend</div>
              <div className="font-extrabold">{marketingCurrency.format(Number(item.spendRupees))}</div>
            </div>
            <dl className="grid w-full grid-cols-2 gap-3 sm:grid-cols-5">
              {formatMarketingMetrics(item, now, canManage).map(([label, value]) => <div key={label} className="min-w-0">
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="text-sm font-semibold whitespace-pre-wrap break-words">{value}</dd>
              </div>)}
            </dl>
          </button>;
          })}
        </div>}
      </section>

      <div className="flex items-center gap-4 text-[10px] text-slate-400 mt-3 print-hide"><span><b className="text-brand">UP</b> Creative uploaded</span><span><b className="text-slate-500">DOWN</b> Creative taken down</span><span className="ml-auto flex items-center gap-1"><BarChart3 size={13}/> Amounts are in INR</span></div>
    </div>

    {editorOpen && <Modal title={editing ? 'Edit ad creative' : duplicating ? 'Duplicate ad creative' : 'Add ad creative'} onClose={() => { if (!busy) closeEditor(); }}>
      <form onSubmit={save} className="space-y-4">
        {canManage && <label className="block"><span className="label">Client</span><SearchSelect label="Search clients" required options={clients} value={form.clientId} onChange={clientId => setForm(current => ({ ...current, clientId }))} /></label>}
        <label className="block"><span className="label">Creative name</span><input className="field" value={form.creativeName} onChange={event => setForm({ ...form, creativeName: event.target.value })} maxLength={160} required/></label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block"><span className="label">Ad platform</span><select className="field" value={form.platform} onChange={event => setForm({ ...form, platform: event.target.value })}>{platforms.map(platform => <option key={platform[0]} value={platform[0]}>{platform[1]}</option>)}</select></label>
          <label className="block"><span className="label">Total spend (₹)</span><input className="field" type="number" min="0" max="9999999999.99" step="0.01" value={totalInput} onChange={event => setForm({ ...form, spend: event.target.value, spendBasis: 'total' })} required={form.spendBasis === 'total'}/></label>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block"><span className="label">Creative uploaded at</span><input className="field" type="datetime-local" value={form.uploadedAt} onChange={event => setForm({ ...form, uploadedAt: event.target.value })} required/></label>
          <label className="block"><span className="label">Taken down at (optional)</span><input className="field" type="datetime-local" value={form.takenDownAt} onChange={event => setForm({ ...form, takenDownAt: event.target.value })}/></label>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="daily-spend" className="label">Daily spend (&#8377;)</label>
              <button type="button" role="switch" aria-checked={form.showDailySpendToClient}
                className={'btn text-xs ' + (form.showDailySpendToClient ? 'btn-primary' : 'btn-light')}
                onClick={() => setForm({ ...form, showDailySpendToClient: !form.showDailySpendToClient })}>
                Show to clients
              </button>
            </div>
            <button type="button" className="btn btn-light text-xs my-2"
              disabled={!dailySpendPaused && (dailyInput === '' || totalInput === '')}
              onClick={() => setForm({
                ...form,
                spend: totalInput,
                spendBasis: 'total',
                fixedDailySpend: dailySpendPaused ? null : dailyInput,
              })}>
              {dailySpendPaused ? 'Resume calculation' : 'Pause calculation'}
            </button>
            <input id="daily-spend" className="field" type="number" min="0" max="9999999999.99" step="0.01" value={dailyInput} readOnly={dailySpendPaused} onChange={event => setForm({ ...form, spend: event.target.value, spendBasis: 'daily' })} required={form.spendBasis === 'daily'} aria-describedby="daily-spend-description"/><span id="daily-spend-description" className="text-xs text-slate-500">{dailySpendPaused ? 'Daily spend stays fixed until you resume the calculation.' : 'Edit either spend field. The calculation includes both campaign dates and uses today for ads still running.'}</span>
          </div>
          <label className="block"><span className="label">Cost per result (₹)</span><input className="field" type="number" min="0" max="9999999999.99" step="0.01" value={form.costPerResult} onChange={event => setForm({ ...form, costPerResult: event.target.value })}/></label>
          <label className="block"><span className="label">Total impressions</span><input className="field" type="number" min="0" max="2147483647" step="1" value={form.totalImpressions} onChange={event => setForm({ ...form, totalImpressions: event.target.value })}/></label>
          <label className="block"><span className="label">Total reach</span><input className="field" type="number" min="0" max="2147483647" step="1" value={form.totalReach} onChange={event => setForm({ ...form, totalReach: event.target.value })}/></label>
        </div>
        <label className="block"><span className="label">Location (optional)</span><input className="field" maxLength={160} value={form.location} onChange={event => setForm({ ...form, location: event.target.value })}/></label>
        <label className="block"><span className="label">Total result</span><textarea className="field min-h-20" value={form.totalResult} onChange={event => setForm({ ...form, totalResult: event.target.value })} maxLength={2000}/></label>
        <label className="block"><span className="label">Creative images (up to 10 per save, 4 MB each)</span><input className="field" type="file" multiple accept={IMAGE_TYPES.join(',')} onChange={selectImages} disabled={busy}/></label>
        {editing && <div className="flex flex-wrap gap-2">
          {marketingImageUrls(editing).map((url, index) => {
            const imageId = editing.images?.find(image => image.imageUrl === url)?.id ?? 'legacy';
            return <div key={url} className="flex flex-col items-center gap-1">
              <img src={url} alt={'Saved creative image ' + (index + 1)} className="w-20 h-20 object-cover rounded-lg bg-slate-100"/>
              <button type="button" disabled={busy} className="btn btn-light text-red-600 text-xs"
                aria-label={'Delete saved image ' + (index + 1)} onClick={() => removeSavedImage(imageId)}>
                <Trash2 size={14}/> Delete
              </button>
            </div>;
          })}
        </div>}
        {pendingImages.length > 0 && <ul className="space-y-2">
          {pendingImages.map(({ file }, index) => <li key={index} className="flex items-center gap-3">
            <PendingImagePreview file={file}/>
            <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
            <button type="button" className="btn btn-light" disabled={busy} aria-label={'Remove ' + file.name}
              onClick={() => setPendingImages(previous => previous.filter((_, position) => position !== index))}><Trash2 size={15}/></button>
          </li>)}
        </ul>}
        <label className="block"><span className="label">Notes (optional)</span><textarea className="field min-h-20" value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} maxLength={2000}/></label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex flex-wrap gap-2 items-center pt-2">
          {editing && <>
            <button type="button" disabled={busy} onClick={() => void duplicate(editing)} className="btn btn-light"><Copy size={15}/> Duplicate</button>
            <button type="button" disabled={busy} onClick={remove} className="btn btn-light text-red-600"><Trash2 size={15}/> Delete</button>
          </>}
          <button disabled={busy} className="btn btn-primary ml-auto">{busy ? <><UploadCloud size={15}/> Saving...</> : editing ? 'Save changes' : 'Save creative'}</button>
        </div>
      </form>
    </Modal>}

    {activeListOpen && <Modal title={`Currently active ads (${activeCount})`} onClose={() => setActiveListOpen(false)}>
      {activeItems.length ? <ul className="divide-y divide-slate-100">{activeItems.map(item => <li key={item.id}><button type="button" className="block w-full py-3 text-left hover:bg-slate-50" onClick={() => { setActiveListOpen(false); openActivity(item); }}><span className="block font-bold text-slate-800">{item.creativeName}</span><span className="mt-1 block text-xs text-slate-600">{item.client?.name || 'Client'} · {platforms.find(platform => platform[0] === item.platform)?.[1] || item.platform} · Started {fmtDate(item.uploadedAt)}</span></button></li>)}</ul>
        : <p className="text-sm text-slate-600">No ads are currently active in this period.</p>}
    </Modal>}

    {selected && <Modal title="Ad creative details" onClose={() => setSelected(null)}>
      <div className="space-y-3">
        {marketingImageUrls(selected).map((url, index) => <img key={url} src={url} alt={selected.creativeName + ' image ' + (index + 1)} className="w-full max-h-72 object-contain rounded-xl bg-slate-50 mb-4"/>)}
      </div>
      <h2 className="text-lg font-extrabold">{selected.creativeName}</h2>
      <p className="text-sm text-slate-500 mt-1">{selected.client?.name} · {platforms.find(platform => platform[0] === selected.platform)?.[1] || selected.platform}</p>
      <div className="grid grid-cols-2 gap-3 mt-5">
        <div className="panel p-3"><div className="text-xs text-slate-500">Estimated period spend</div><b>{marketingCurrency.format(periodSpend(selected))}</b></div>
        <div className="panel p-3"><div className="text-xs text-slate-500">Uploaded</div><b>{fmtDate(selected.uploadedAt)}</b></div>
        <div className="panel p-3 col-span-2"><div className="text-xs text-slate-500">Taken down</div><b>{selected.takenDownAt ? fmtDate(selected.takenDownAt) : 'Still active'}</b></div>
      </div>
      <dl className="grid grid-cols-2 gap-3 mt-3">
        {formatMarketingMetrics(selected, now).map(([label, value]) => <div key={label} className="panel p-3 min-w-0">
          <dt className="text-xs text-slate-500">{label}</dt>
          <dd className="font-bold whitespace-pre-wrap break-words">{value}</dd>
        </div>)}
      </dl>
      {role === 'CLIENT' && <p className="mt-4 text-[10px] text-slate-600">{adSpendGstNotice}</p>}
      {selected.notes && <p className="text-sm text-slate-600 mt-4 whitespace-pre-wrap">{selected.notes}</p>}
      <p className="text-xs text-slate-400 mt-5">View only</p>
    </Modal>}
  </>;
}
