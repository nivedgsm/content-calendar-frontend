"use client";

import { useEffect, useId, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, CalendarDays, ChevronDown, CircleCheck, Filter, Layers, MoreHorizontal, Plus, Search, Trash2, Users } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Modal from '@/components/modal';
import { API_BASE, PRODUCTION_API_BASE, api } from '@/lib/api';
import styles from './leads.module.css';

const statuses = ['New', 'Qualified', 'In Progress', 'Converted', 'Lost'] as const;
type Status = typeof statuses[number];
type Lead = { id: string; fullName: string; email: string; phone: string; projectType: string; projectBudget: string | null; createdAt: string };
type Inbox = { leads: Lead[]; pageCount: number; formToken: string | null };
const projects = ['Integrated Marketing (IMC)', 'Content Production', 'Branding', 'Web & Digital Solutions', 'Other'];
const colors = ['#8b1017', '#d43844', '#ed747b', '#f4a5a9', '#f9dfe1'];
const cards = [
  { label: 'Total Leads', icon: Users },
  { label: 'Qualified Leads', icon: CalendarDays, status: 'Qualified' },
  { label: 'In Progress', icon: Layers, status: 'In Progress' },
  { label: 'Converted', icon: CircleCheck, status: 'Converted' },
] as const;
const dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const chartLabel = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' });
const statusKey = 'cf_lead_statuses';

function daysAgo(days: number) {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - days);
  return day;
}

export default function LeadsPage() {
  const gradient = useId();
  const [inbox, setInbox] = useState<Inbox>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<Status | 'All Leads'>('All Leads');
  const [query, setQuery] = useState('');
  const [project, setProject] = useState('');
  const [showFilter, setShowFilter] = useState(false);
  const [ascending, setAscending] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [leadStatuses, setLeadStatuses] = useState<Record<string, Status>>({});
  const [editing, setEditing] = useState<Lead>();
  const [deleting, setDeleting] = useState<Lead>();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [setupMessage, setSetupMessage] = useState('');

  useEffect(() => {
    try { setLeadStatuses(JSON.parse(sessionStorage.getItem(statusKey) || '{}')); }
    catch { setLeadStatuses({}); }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const first = await api<Inbox>('/leads?page=1', { signal });
        const leads = new Map(first.leads.map(lead => [lead.id, lead]));
        // Reads are paginated by the API. Load in batches to keep requests bounded.
        for (let page = 2; page <= first.pageCount && !signal.aborted; page += 4) {
          const pages = await Promise.all(Array.from({ length: Math.min(4, first.pageCount - page + 1) },
            (_, index) => api<Inbox>('/leads?page=' + (page + index), { signal })));
          for (const result of pages) for (const lead of result.leads) leads.set(lead.id, lead);
        }
        if (!signal.aborted) setInbox({ ...first, leads: [...leads.values()] });
      } catch (cause) {
        if (!signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load leads.');
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [refresh]);

  function statusOf(lead: Lead) {
    return leadStatuses[lead.id] || 'New';
  }

  const leads = inbox?.leads ?? [];
  const start = daysAgo(days - 1);
  const earlier = daysAgo(days * 2 - 1);
  const current = leads.filter(lead => new Date(lead.createdAt) >= start);
  const previous = leads.filter(lead => {
    const received = new Date(lead.createdAt);
    return received >= earlier && received < start;
  });
  const trend = Array.from({ length: days }, (_, index) => {
    const day = daysAgo(days - 1 - index);
    const next = new Date(day);
    next.setDate(next.getDate() + 1);
    return { date: chartLabel.format(day), leads: current.filter(lead => {
      const received = new Date(lead.createdAt);
      return received >= day && received < next;
    }).length };
  });
  const distribution = projects.map((name, index) => ({
    name, color: colors[index], value: current.filter(lead => (
      projects.find(option => option.toLowerCase() === lead.projectType.trim().toLowerCase()) || 'Other'
    ) === name).length,
  }));
  const projectOptions = [...new Set([...projects, ...leads.map(lead => lead.projectType)])];
  const search = query.trim().toLowerCase();
  const visible = current.filter(lead =>
    (tab === 'All Leads' || statusOf(lead) === tab) && (!project || lead.projectType === project)
    && [lead.fullName, lead.email, lead.phone, lead.projectType].some(value => value.toLowerCase().includes(search)),
  ).sort((left, right) => (ascending ? 1 : -1) * (Date.parse(left.createdAt) - Date.parse(right.createdAt)));
  const allSelected = visible.length > 0 && visible.every(lead => selected.includes(lead.id));

  async function enableForm() {
    const result = await api<{ formToken: string }>('/leads/form', { method: 'POST' });
    setInbox(value => value && { ...value, formToken: result.formToken });
    return result.formToken;
  }

  async function addLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setFormError('');
    try {
      const token = inbox?.formToken || await enableForm();
      await api('/public/leads/' + encodeURIComponent(token), { method: 'POST', body: JSON.stringify(body) });
      setAdding(false);
      setTab('All Leads');
      setQuery('');
      setProject('');
      setAscending(false);
      setRefresh(value => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Could not add lead.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deleting || busy) return;
    const { id } = deleting;
    setBusy(true);
    setFormError('');
    try {
      await api('/leads/' + encodeURIComponent(id), { method: 'DELETE' });
      setInbox(value => value && ({ ...value, leads: value.leads.filter(lead => lead.id !== id) }));
      setSelected(value => value.filter(selectedId => selectedId !== id));
      const next = { ...leadStatuses };
      delete next[id];
      setLeadStatuses(next);
      try { sessionStorage.setItem(statusKey, JSON.stringify(next)); } catch { /* Keep changes in memory. */ }
      setDeleting(undefined);
      setRefresh(value => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Could not delete lead.');
    } finally {
      setBusy(false);
    }
  }

  function saveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const status = new FormData(event.currentTarget).get('status') as Status;
    const next = { ...leadStatuses, [editing.id]: status };
    try { sessionStorage.setItem(statusKey, JSON.stringify(next)); } catch { /* Keep changes in memory. */ }
    setLeadStatuses(next);
    setEditing(undefined);
  }

  const submissionPath = inbox?.formToken ? '/public/leads/' + inbox.formToken : '';
  const productionEndpoint = submissionPath ? PRODUCTION_API_BASE + submissionPath : '';
  const localEndpoint = submissionPath && API_BASE !== PRODUCTION_API_BASE ? API_BASE + submissionPath : '';
  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <div>
          <p className={styles.eyebrow}>Leads &amp; Inquiries</p>
          <h1>Lead Analytics</h1>
          <p>Track, manage and analyse inquiries from your website and campaigns.</p>
        </div>
        <div className={styles.actions}>
          <label className={styles.control}><CalendarDays size={16} /><select aria-label="Date range" value={days} onChange={event => setDays(Number(event.target.value))}>
            {[7, 30, 90].map(value => <option key={value} value={value}>Last {value} days</option>)}
          </select><ChevronDown size={13} /></label>
          <button className={styles.primary} onClick={() => { setFormError(''); setAdding(true); }} disabled={!inbox}><Plus size={17} />Add lead</button>
        </div>
      </header>

      <section aria-label="Lead totals" className={styles.cards}>
        {cards.map(card => {
          const status = 'status' in card ? card.status : undefined;
          const count = status ? current.filter(lead => statusOf(lead) === status).length : current.length;
          const baseline = status ? previous.filter(lead => statusOf(lead) === status).length : previous.length;
          const change = baseline ? Math.round((count - baseline) / baseline * 100) : null;
          return <article className={styles.card} key={card.label}>
            <span className={styles.icon}><card.icon size={22} strokeWidth={1.6} /></span>
            <div><h2>{card.label}</h2><div className={styles.metric}><strong>{inbox ? count : '–'}</strong>
              {change !== null && change !== 0 && <span className={change < 0 ? styles.decline : styles.growth}>
                {change < 0 ? <ArrowDown size={12} /> : <ArrowUp size={12} />}{change > 0 ? '+' : ''}{change}%
              </span>}</div>
              {!status && <p>vs. previous {days} days</p>}
            </div>
          </article>;
        })}
      </section>

      <section className={styles.charts} aria-label="Lead charts">
        <article className={styles.panel}>
          <h2>Leads Over Time</h2>
          <div className={styles.timeline}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={trend} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ef4851" stopOpacity={0.42} /><stop offset="100%" stopColor="#ef4851" stopOpacity={0.025} /></linearGradient></defs>
                <CartesianGrid vertical={false} stroke="#eee8ea" />
                <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={22} tickMargin={8} tick={{ fill: '#525463', fontSize: 11 }} />
                <YAxis width={28} allowDecimals={false} domain={[0, (max: number) => Math.max(4, max)]} axisLine={false} tickLine={false} tick={{ fill: '#525463', fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#ebe4e6', fontSize: 12 }} />
                <Area type="monotone" dataKey="leads" name="Leads" stroke="#df0716" strokeWidth={2} fill={'url(#' + gradient + ')'} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className={styles.panel}>
          <h2>Leads by Project Type</h2>
          <div className={styles.breakdown}>
            <div className={styles.donut} aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart><Pie data={current.length ? distribution : [{ name: 'No leads', value: 1, color: '#f1e8ea' }]} dataKey="value" innerRadius="66%" outerRadius="98%" startAngle={90} endAngle={-270} stroke="none">
                  {(current.length ? distribution : [{ name: 'No leads', color: '#f1e8ea' }]).map(item => <Cell key={item.name} fill={item.color} />)}
                </Pie></PieChart>
              </ResponsiveContainer>
              <div><strong>{inbox ? current.length : '–'}</strong><span>Total Leads</span></div>
            </div>
            <ul>{distribution.map(item => <li key={item.name}><i style={{ background: item.color }} /><span>{item.name}</span><span>{current.length ? Math.round(item.value / current.length * 100) : 0}%</span></li>)}</ul>
          </div>
        </article>
      </section>

      <section aria-label="Lead inbox" aria-busy={loading}>
        <div className={styles.toolbar}>
          <div className={styles.tabs} aria-label="Filter by status">
            {(['All Leads', 'Qualified', 'In Progress', 'Converted', 'Lost'] as const).map(label =>
              <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>,
            )}
          </div>
          <div className={styles.actions}>
            <label className={styles.control}><Search size={15} /><input aria-label="Search leads" placeholder="Search leads..." value={query} onChange={event => setQuery(event.target.value)} /></label>
            <button className={styles.control} aria-expanded={showFilter} aria-controls="lead-project-filter" onClick={() => setShowFilter(value => !value)}><Filter size={15} />Filter{project && <span aria-label="Project filter active">•</span>}</button>
          </div>
        </div>
        <div id="lead-project-filter" hidden={!showFilter} className={styles.filters}>
          <label>Project type <select className="field" value={project} onChange={event => setProject(event.target.value)}><option value="">All project types</option>{projectOptions.map(item => <option key={item}>{item}</option>)}</select></label>
        </div>
        <div className={styles.tablePanel}>
          <table>
            <thead><tr>
              <th scope="col"><input type="checkbox" aria-label="Select all visible leads" checked={allSelected} disabled={!visible.length} onChange={() => setSelected(value => {
                const ids = visible.map(lead => lead.id);
                return allSelected ? value.filter(id => !ids.includes(id)) : [...new Set([...value, ...ids])];
              })} /></th>
              <th scope="col">Contact</th><th scope="col">Project Type</th><th scope="col">Budget</th><th scope="col">Status</th>
              <th scope="col" aria-sort={ascending ? 'ascending' : 'descending'}><button onClick={() => setAscending(value => !value)}>Received {ascending ? <ArrowUp size={12} /> : <ArrowDown size={12} />}</button></th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>
              {(error || !visible.length) && <tr><td colSpan={7} className={styles.empty}>
                {error ? <span role="alert">{error} <button className="underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></span>
                  : loading ? <span role="status">Loading leads…</span> : 'No leads match this view.'}
              </td></tr>}
              {!error && visible.map(lead => <tr key={lead.id}>
                <td><input type="checkbox" aria-label={'Select ' + lead.fullName} checked={selected.includes(lead.id)}
                  onChange={() => setSelected(value => value.includes(lead.id) ? value.filter(id => id !== lead.id) : [...value, lead.id])} /></td>
                <td><strong>{lead.fullName}</strong><small>{lead.email} <span>·</span> {lead.phone}</small></td>
                <td><span className={styles.pill}>{lead.projectType}</span></td>
                <td>{lead.projectBudget || 'Not provided'}</td>
                <td><span className={styles.pill} data-status={statusOf(lead)}>{statusOf(lead)}</span></td>
                <td><time dateTime={lead.createdAt}>{dateLabel.format(new Date(lead.createdAt))}</time></td>
                <td><button className={styles.rowAction} aria-label={'Manage lead for ' + lead.fullName} onClick={() => setEditing(lead)}><MoreHorizontal size={17} /></button>
                  <button type="button" className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                    aria-label={'Delete lead for ' + lead.fullName} disabled={busy}
                    onClick={() => { setFormError(''); setDeleting(lead); }}><Trash2 size={15} />Delete</button></td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>

      {inbox && <details className={styles.setup}>
        <summary>Website form setup</summary>
        <div>
          {productionEndpoint ? <>
            <p>Set the production website’s <code>NEXT_PUBLIC_CONTENTFLOW_LEAD_URL</code> to this URL and redeploy the website.</p>
            <label htmlFor="production-lead-url">Production submission URL</label>
            <div className={styles.actions}>
              <input id="production-lead-url" className="field" readOnly value={productionEndpoint} onFocus={event => event.currentTarget.select()} />
              <button type="button" className={styles.control} onClick={async () => {
                try { await navigator.clipboard.writeText(productionEndpoint); setSetupMessage('Production URL copied.'); }
                catch { setSetupMessage('Select and copy the production URL from the field.'); }
              }}>Copy production URL</button>
            </div>
            {localEndpoint && <div>
              <label htmlFor="local-lead-url">Local testing URL</label>
              <input id="local-lead-url" className="field" readOnly value={localEndpoint} onFocus={event => event.currentTarget.select()} />
            </div>}
          </> : <button className={styles.control} disabled={busy} onClick={async () => {
            setBusy(true);
            setSetupMessage('');
            try { await enableForm(); }
            catch (cause) { setSetupMessage(cause instanceof Error ? cause.message : 'Could not enable the form.'); }
            finally { setBusy(false); }
          }}>Enable website submissions</button>}
          {setupMessage && <p role="status">{setupMessage}</p>}
        </div>
      </details>}

      {deleting && <Modal title="Delete lead" onClose={() => { if (!busy) setDeleting(undefined); }}>
        <form onSubmit={deleteLead} className={styles.form}>
          <p>Permanently delete the lead for <strong>{deleting.fullName}</strong>?</p>
          {formError && <p role="alert" className="text-red-700">{formError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn btn-light" disabled={busy} onClick={() => setDeleting(undefined)}>Cancel</button>
            <button type="submit" className="btn btn-primary disabled:opacity-50" disabled={busy}>{busy ? 'Deleting…' : 'Delete lead'}</button>
          </div>
        </form>
      </Modal>}

      {adding && <Modal title="Add lead" onClose={() => { if (!busy) setAdding(false); }}>
        <form onSubmit={addLead} className={styles.form}>
          <label>Full name<input className="field" name="fullName" required maxLength={150} /></label>
          <label>Email<input className="field" name="email" type="email" required maxLength={254} /></label>
          <label>Phone<input className="field" name="phone" type="tel" required maxLength={40} /></label>
          <label>Project type<select className="field" name="projectType" required defaultValue=""><option disabled value="">Select a project type</option>{projectOptions.map(item => <option key={item}>{item}</option>)}</select></label>
          <label>Budget<input className="field" name="projectBudget" maxLength={100} /></label>
          {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
          <button className={styles.primary} disabled={busy}>{busy ? 'Adding…' : 'Add lead'}</button>
        </form>
      </Modal>}
      {editing && <Modal title={editing.fullName} onClose={() => setEditing(undefined)}>
        <form onSubmit={saveStatus} className={styles.form}>
          <p className="text-sm text-slate-600">{editing.email} · {editing.phone}</p>
          <label>Status<select className="field" name="status" defaultValue={statusOf(editing)}>{statuses.map(status => <option key={status}>{status}</option>)}</select></label>
          <p className="text-xs text-slate-600">Status changes are saved for this browser session.</p>
          <button className={styles.primary}>Save status</button>
        </form>
      </Modal>}
    </div>
  );
}
