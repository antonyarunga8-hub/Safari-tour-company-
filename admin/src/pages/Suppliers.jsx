import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { AskModal, Due, RecordModal, RecordTable, Section, options, useStaffNames } from '../components/records';
import { Alert, Button, FilterTabs, Panel, Results, SearchBox, StatusBadge, inputClass, useFeedback, usePaged } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useSorted } from '../hooks/useData';
import { downloadDocument, listDocuments, saveRecord, uploadDocument } from '../lib/api';
import { downloadCsv, errorMessage, formatDateTime } from '../lib/format';
import { SERVICE_STATUS, STEPS, SUPPLIER_CHECKS, SUPPLIER_STATUS, SUPPLIER_TYPES, verificationChecks } from '../lib/options';

const FIELDS = [
  { name: 'name', label: 'Business name', required: true, maxLength: 150 },
  { name: 'type', label: 'Type', type: 'select', required: true, options: options(SUPPLIER_TYPES) },
  { name: 'contactName', label: 'Contact person', maxLength: 100 },
  { name: 'ownerUid', label: 'Relationship owner', type: 'staff', area: 'suppliers' },
  { name: 'email', label: 'Email address', type: 'email', maxLength: 254 },
  { name: 'phone', label: 'Phone number', type: 'tel', maxLength: 20 },
  { name: 'country', label: 'Country', maxLength: 80 },
  { name: 'location', label: 'Town, park or area', maxLength: 200 },
  { name: 'website', label: 'Website', type: 'url', maxLength: 300, hint: 'Starts with https://' },
  { name: 'capacity', label: 'Capacity', type: 'number', min: 0, max: 10000, step: 1, hint: 'Beds, seats or people per day.' },
  { name: 'services', label: 'Services', type: 'textarea', maxLength: 3000 },
  { name: 'languages', label: 'Languages', type: 'lines', hint: 'One per line.' },
  { name: 'licenceNumber', label: 'Licence number', maxLength: 100 },
  { name: 'licenceExpiry', label: 'Licence expiry', type: 'date' },
  { name: 'insuranceExpiry', label: 'Insurance expiry', type: 'date', hint: 'A task is created before a document expires.' },
  { name: 'rateNotes', label: 'Agreed rates', type: 'textarea', maxLength: 3000 },
  { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 5000 },
];
const STEP_LABELS = { under_review: 'Start review', verified: 'Mark verified', active: 'Make active', suspended: 'Suspend', rejected: 'Reject' };

function Documents({ supplierId }) {
  const { run, busy } = useFeedback();
  const [files, setFiles] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => listDocuments(supplierId).then(setFiles, (e) => setError(errorMessage(e))), [supplierId]);
  useEffect(() => { load(); }, [load]);
  const upload = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (file && await run(() => uploadDocument(supplierId, file), 'Document added.')) load();
  };
  return (
    <Section title="Documents" action={(
      <label className="px-4 py-2.5 rounded-xl text-xs font-bold bg-white border border-stone-300 cursor-pointer hover:bg-stone-100 focus-within:outline focus-within:outline-2 focus-within:outline-savanna-600">Add document
        <input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png" disabled={busy} onChange={upload} /></label>
    )}>
      {error && <Alert>{error}</Alert>}
      {files && (files.length ? <ul className="space-y-1">{files.map((f) => <li key={f.fullPath}><button type="button" className="underline text-safari-800 break-all text-left" onClick={() => run(() => downloadDocument(f), 'Document downloaded.')}>{f.name}</button></li>)}</ul> : <p className="text-stone-600">No documents yet. PDF, JPEG or PNG, under 10 MB. Only the supplier team can open them.</p>)}
    </Section>
  );
}

function SupplierModal({ supplier, onClose, onSaved }) {
  const { run, busy } = useFeedback();
  const { can } = useAuth();
  const nameOf = useStaffNames();
  const services = useSorted('bookingServices');
  const [asking, setAsking] = useState(null);
  const editable = can('suppliers');
  if (!supplier) return <RecordModal type="suppliers" title="New supplier" subtitle="It starts as a prospect, before any contact." fields={FIELDS} onClose={onClose} onSaved={onSaved} size="max-w-3xl" />;
  const checks = supplier.checks || {};
  const needed = verificationChecks(supplier.type);
  const move = (status) => (['rejected', 'suspended'].includes(status) ? setAsking(status) : run(() => saveRecord('suppliers', { status }, supplier.id), `Supplier is now ${SUPPLIER_STATUS[status].toLowerCase()}.`));
  const theirs = services.data.filter((s) => s.supplierId === supplier.id);
  return (
    <>
      <RecordModal type="suppliers" title={supplier.name} subtitle={<span className="flex gap-3 items-center"><StatusBadge status={supplier.status} label={SUPPLIER_STATUS[supplier.status]} />{SUPPLIER_TYPES[supplier.type]}{supplier.source === 'website' && ' · Applied on the website'}</span>}
        size="max-w-3xl" record={supplier} fields={FIELDS} readOnly={!editable} onClose={onClose} success="Supplier saved." remove={{ name: supplier.name, message: 'The profile and its documents will be removed permanently.' }}
        top={(
          <div className="space-y-4">
            <fieldset className="grid sm:grid-cols-2 gap-2" disabled={busy || !editable}>
              <legend className="font-bold mb-2">Onboarding steps</legend>
              {options(SUPPLIER_CHECKS).filter(([key]) => key !== 'siteVisit' || supplier.type === 'accommodation').map(([key, label]) => (
                <label key={key} className="flex items-start gap-3 p-3 rounded-xl bg-stone-50 border border-stone-200">
                  <input type="checkbox" className="w-5 h-5 accent-safari-800" checked={Boolean(checks[key])} onChange={(e) => run(() => saveRecord('suppliers', { checks: { ...checks, [key]: e.target.checked } }, supplier.id), 'Step saved.')} />
                  <span><span className="font-semibold">{label}</span><span className="block text-xs text-stone-600">{supplier.checkLog?.[key]?.done ? `${nameOf(supplier.checkLog[key].by)}, ${formatDateTime(supplier.checkLog[key].at)}` : needed.includes(key) ? 'Needed to verify' : 'Needed to activate'}</span></span>
                </label>
              ))}
            </fieldset>
            {supplier.decisionNote && ['rejected', 'suspended'].includes(supplier.status) && <p>Reason: {supplier.decisionNote}</p>}
            {editable && <div className="flex flex-wrap gap-2">{STEPS.suppliers[supplier.status].map((status) => <Button key={status} disabled={busy} variant={['rejected', 'suspended'].includes(status) ? 'danger' : 'success'} onClick={() => move(status)}>{STEP_LABELS[status]}</Button>)}</div>}
          </div>
        )}>
        {editable && <Documents supplierId={supplier.id} />}
        <Section title={`Booking services (${theirs.length})`}><ServiceList services={theirs} showBooking /></Section>
      </RecordModal>
      {asking && <AskModal title={STEP_LABELS[asking]} button={STEP_LABELS[asking]} variant="danger" success="Supplier updated." onClose={() => setAsking(null)} fields={[{ name: 'decisionNote', label: 'Reason', type: 'textarea', required: true, maxLength: 1000 }]} onSubmit={(v) => saveRecord('suppliers', { ...v, status: asking }, supplier.id)} />}
    </>
  );
}

export function ServiceList({ services, showBooking }) {
  const { run, busy } = useFeedback();
  if (!services.length) return <p className="text-stone-600">Nothing requested yet.</p>;
  return (
    <ul className="space-y-3">
      {services.map((s) => (
        <li key={s.id} className="p-3 rounded-xl border border-stone-200 bg-stone-50 space-y-2">
          <div className="flex flex-wrap justify-between gap-2"><span className="font-semibold">{showBooking ? s.bookingReference : `${s.supplierName} (${SUPPLIER_TYPES[s.supplierType]})`}</span><StatusBadge status={s.status} label={SERVICE_STATUS[s.status]} /></div>
          <p className="text-xs"><Due date={s.startDate} closed /> to <Due date={s.endDate} closed />{s.costUsd ? ` · Cost $${s.costUsd}` : ''}{s.notes && ` · ${s.notes}`}</p>
          <div className="flex flex-wrap gap-2">{STEPS.bookingServices[s.status].map((status) => <Button key={status} disabled={busy} aria-label={`${s.supplierName}: ${SERVICE_STATUS[status]}`} onClick={() => run(() => saveRecord('bookingServices', { status }, s.id), `Service is now ${SERVICE_STATUS[status].toLowerCase()}.`)}>{status === 'requested' ? 'Request again' : { confirmed: 'Supplier confirmed', declined: 'Supplier declined', cancelled: 'Cancel service' }[status]}</Button>)}</div>
        </li>
      ))}
    </ul>
  );
}

/** Lodges, guides and vehicles for one booking. */
export function BookingServices({ booking }) {
  const services = useSorted('bookingServices');
  const suppliers = useSorted('suppliers');
  const [adding, setAdding] = useState(false);
  const active = suppliers.data.filter((s) => s.status === 'active');
  const open = ['pending', 'confirmed'].includes(booking.status);
  return (
    <Section title="Suppliers for this trip" action={open && <Button onClick={() => setAdding(true)}>Request a supplier</Button>}>
      <ServiceList services={services.data.filter((s) => s.bookingId === booking.id)} />
      {adding && <RecordModal type="bookingServices" title="Request a supplier" subtitle="This records the request. Contact the supplier yourself." onClose={() => setAdding(false)} success="Request recorded."
        extra={{ bookingId: booking.id }} defaults={{ startDate: booking.startDate, endDate: booking.endDate }}
        fields={[
          { name: 'supplierId', label: 'Active supplier', type: 'select', required: true, wide: true, options: active.map((s) => [s.id, `${s.name} (${SUPPLIER_TYPES[s.type]})`]), hint: active.length ? undefined : 'No supplier is active yet.' },
          { name: 'startDate', label: 'From', type: 'date', required: true }, { name: 'endDate', label: 'To', type: 'date', required: true },
          { name: 'costUsd', label: 'Cost (USD)', type: 'number', min: 0, step: '0.01' }, { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000 },
        ]} />}
    </Section>
  );
}

export default function Suppliers({ openId, onOpen }) {
  const suppliers = useSorted('suppliers');
  const { can } = useAuth();
  const nameOf = useStaffNames();
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const count = (s) => suppliers.data.filter((x) => x.status === s).length;
  const shown = suppliers.data.filter((s) => (status === 'all' || s.status === status) && (!type || s.type === type) && [s.name, s.location, s.country, s.services].some((v) => String(v || '').toLowerCase().includes(term)));
  const [page, pager] = usePaged(shown);
  const current = suppliers.data.find((s) => s.id === openId);
  return (
    <div className="space-y-6">
      <Panel className="p-4 space-y-3">
        <div className="flex flex-wrap gap-3">
          <SearchBox label="Search suppliers" value={search} onChange={setSearch} />
          <select aria-label="Type" className={`${inputClass} !w-auto`} value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{options(SUPPLIER_TYPES).map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>
          <Button disabled={!shown.length} onClick={() => downloadCsv('suppliers', ['Name', 'Type', 'Status', 'Contact', 'Email', 'Phone', 'Location', 'Country', 'Licence expiry', 'Insurance expiry'], shown.map((s) => [s.name, SUPPLIER_TYPES[s.type], SUPPLIER_STATUS[s.status], s.contactName, s.email, s.phone, s.location, s.country, s.licenceExpiry, s.insuranceExpiry]))}>Download</Button>
          {can('suppliers') && <Button variant="primary" onClick={() => onOpen('new')}><Plus className="w-4 h-4" aria-hidden="true" /> New supplier</Button>}
        </div>
        <FilterTabs label="Status" value={status} onChange={setStatus} options={[['all', 'All', suppliers.data.length], ...options(SUPPLIER_STATUS).map(([id, text]) => [id, text, count(id)])]} />
      </Panel>
      <Results state={suppliers} count={shown.length} empty="No suppliers here. Applications from the website's Work With Us page appear automatically.">
        <RecordTable label="Suppliers" rows={page} onOpen={onOpen} footer={pager} columns={[
          ['Name', (s) => s.name], ['Type', (s) => SUPPLIER_TYPES[s.type]], ['Area', (s) => [s.location, s.country].filter(Boolean).join(', ') || 'Not given'],
          ['Status', (s) => <StatusBadge status={s.status} label={SUPPLIER_STATUS[s.status]} />],
          ['Steps done', (s) => { const keys = [...verificationChecks(s.type), 'agreement', 'ratesAgreed']; return `${keys.filter((k) => s.checks?.[k]).length} of ${keys.length}`; }],
          ['Licence expiry', (s) => <Due date={s.licenceExpiry} />], ['Owner', (s) => nameOf(s.ownerUid)],
        ]} />
      </Results>
      {(openId === 'new' || current) && <SupplierModal key={openId} supplier={current} onClose={() => onOpen(null)} onSaved={onOpen} />}
    </div>
  );
}
