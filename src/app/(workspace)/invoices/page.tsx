'use client';
import { SkeletonBlock } from '@/components/loading-skeleton';


import { useEffect, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { Globe, Mail, MapPin, Phone, Plus, Printer, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import styles from './invoice.module.css';

const brandName = 'Global Studio Media';
const money = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' });

const invoiceFields = [
  ['date', 'Invoice date', 'date'], ['number', 'Invoice number', 'text'],
  ['recipient', 'Billed to', 'multiline'], ['sender', 'From', 'multiline'],
] as const;

function initialFields() {
  return {
    date: '', number: '', recipient: '', sender: brandName + '\nTrivandrum, Kerala - India',
  };
}

function blankLine(id: number) {
  return { id, item: '', quantity: '1', gst: '', price: '' };
}

function amountInPaise(line: ReturnType<typeof blankLine>) {
  const base = Math.round(Number(line.quantity) * Number(line.price) * 100);
  return base + Math.round(base * Number(line.gst) / 100);
}

export default function InvoicesPage() {
  const [fields, setFields] = useState(initialFields);
  const [lastInvoiceNumber, setLastInvoiceNumber] = useState<string | null>(null);
  const [loadingNumber, setLoadingNumber] = useState(true);
  const [numberError, setNumberError] = useState('');
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState(() => [blankLine(1)]);
  const total = lines.reduce((sum, line) => sum + amountInPaise(line), 0);
  const invoiceDate = fields.date ? dateFormat.format(new Date(fields.date + 'T00:00:00Z')) : '';

  useEffect(() => {
    api<{ lastInvoiceNumber: string | null }>('/media-company')
      .then(company => setLastInvoiceNumber(company.lastInvoiceNumber))
      .catch(cause => setNumberError(cause instanceof Error ? cause.message : 'Could not load the last invoice number.'))
      .finally(() => setLoadingNumber(false));
  }, []);

  async function printInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNumberError('');
    try {
      const saved = await api<{ number: string }>('/media-company/invoice-number', {
        method: 'PUT', body: JSON.stringify({ number: fields.number }),
      });
      setLastInvoiceNumber(saved.number);
      window.print();
    } catch (cause) {
      setNumberError(cause instanceof Error ? cause.message : 'Could not save the invoice number.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className={styles.workspace}>
        <h1 className="text-3xl font-extrabold mb-5 print-hide">Invoice generator</h1>
        <div className={styles.layout}>
          <form onSubmit={printInvoice} className="panel p-5 space-y-5 print-hide">
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="font-extrabold mb-3">Invoice details</legend>
              {invoiceFields.map(([key, label, type]) => {
                return <label key={key}>
                  <span className="label">{label}</span>
                  {type === 'multiline'
                    ? <textarea className="field" rows={2} required value={fields[key]} onChange={event => setFields({ ...fields, [key]: event.target.value })}/>
                    : <input className="field" type={type} required maxLength={key === 'number' ? 100 : undefined} value={fields[key]} onChange={event => setFields({ ...fields, [key]: event.target.value })}/>}
                  {key === 'number' && (loadingNumber ? <SkeletonBlock className="mt-2 h-3 w-28" /> : <span className="mt-1 block text-xs text-slate-600">Last used: <strong>{lastInvoiceNumber || 'No invoice number saved yet'}</strong></span>)}
                </label>;
              })}
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="font-extrabold mb-3">Line items</legend>
              {lines.map((line, index) => (
                <div key={line.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <b className="text-sm">Item {index + 1}</b>
                    <button type="button" className="btn btn-light !p-2" aria-label={'Remove item ' + (index + 1)} disabled={lines.length === 1}
                      onClick={() => setLines(previous => previous.filter(entry => entry.id !== line.id))}><Trash2 size={15}/></button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <label className="col-span-full">
                      <span className="label">Description</span>
                      <textarea required rows={2} className="field" value={line.item} onChange={event => {
                        const value = event.target.value;
                        setLines(previous => previous.map(entry => entry.id === line.id ? { ...entry, item: value } : entry));
                      }}/>
                    </label>
                    {([['quantity', 'Quantity', '0.01', '999999'], ['gst', 'GST (%)', '0', '100'], ['price', 'Unit price (₹)', '0', '999999999']] as const).map(([key, label, min, max]) => (
                      <label key={key}>
                        <span className="label">{label}</span>
                        <input className="field" type="number" min={min} max={max} step="0.01" required={key !== 'gst'} value={line[key]} onChange={event => {
                          const value = event.target.value;
                          setLines(previous => previous.map(entry => entry.id === line.id ? { ...entry, [key]: value } : entry));
                        }}/>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <button type="button" className="btn btn-light" onClick={() => setLines(previous => [...previous, blankLine(previous[previous.length - 1].id + 1)])}>
                <Plus size={16}/> Add item
              </button>
            </fieldset>
            {numberError && <p role="alert" className="text-sm text-red-700">{numberError}</p>}
            <button type="submit" disabled={saving} className="btn btn-primary w-full disabled:opacity-50"><Printer size={17}/> {saving ? 'Saving number…' : 'Print / Save as PDF'}</button>
          </form>

          <div className={styles.preview}>
            <article className={styles.sheet} aria-label="Invoice preview">
              <header className={styles.header}>
                <h2>INVOICE</h2>
                <Image src="/mascot-logo.png" alt="Global Studio Media" width={256} height={181} loading="eager"/>
              </header>
              <div className={styles.body}>
                <div className={styles.dateRow}>
                  <span><b>Date:</b> {invoiceDate || '—'}</span>
                  <span>NO. {fields.number || '—'}</span>
                </div>
                <div className={styles.parties}>
                  <div><b>Billed to:</b><div>{fields.recipient || '—'}</div></div>
                  <div><b>From:</b><div>{fields.sender || '—'}</div></div>
                </div>
                <table className={styles.items}>
                  <colgroup><col/><col/><col/><col/><col/></colgroup>
                  <thead><tr>{['Item', 'Quantity', 'GST', 'Price', 'Amount'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
                  <tbody className={lines.length === 1 ? styles.singleItem : undefined}>
                    {lines.map(line => <tr key={line.id}>
                      <td>{line.item || '—'}</td><td>{line.quantity || '—'}</td>
                      <td>{line.gst === '' ? '' : line.gst + '%'}</td>
                      <td>{line.price === '' ? '—' : money.format(Number(line.price))}</td>
                      <td>{line.price === '' ? '—' : money.format(amountInPaise(line) / 100)}</td>
                    </tr>)}
                    <tr className={styles.total}><th scope="row" colSpan={4}>Total</th><td>{money.format(total / 100)}</td></tr>
                  </tbody>
                </table>
                <div className={styles.payment}>
                  <div className={styles.account}>
                    <b>ACCOUNT DETAILS :</b>
                    <div>
                      <div>GLOBAL STUDIO MEDIA</div>
                      <div>Union Bank of India</div>
                      <div>Account Number: 336301010211478</div>
                      <div>IFSC: UBIN0533637</div>
                    </div>
                  </div>
                  <div className={styles.note}><b>Note:</b> Thank you for choosing us!</div>
                </div>
              </div>
              <footer className={styles.footer}>
                <div className={styles.contacts}>
                  <div><Phone aria-hidden="true"/><span>+91 75599 74470, +91 9778 473571</span></div>
                  <div><MapPin aria-hidden="true"/><span>Thiruvananthapuram, Kerala, India</span></div>
                </div>
                <b className={styles.wordmark}>Global<br/>Studio Media.</b>
                <div className={styles.contacts}>
                  <div><span>www.globalstudiomedia.com</span><Globe aria-hidden="true"/></div>
                  <div><span>Contact@globalstudiomedia</span><Mail aria-hidden="true"/></div>
                </div>
              </footer>
            </article>
          </div>
        </div>
      </div>
    </>
  );
}
