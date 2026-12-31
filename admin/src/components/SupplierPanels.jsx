/** Documents, contact history and requests to a supplier. */
import { useEffect, useMemo, useState } from 'react';
import { collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useLive } from '../hooks/useData';
import { downloadDocument, listDocuments, reviewSupplierDocument, supplierContact, uploadDocument } from '../lib/api';
import { formatDateTime, formatDay, millis } from '../lib/format';
import { CONTACT_CHANNELS, DOCUMENT_STATUS, SUPPLIER_DOCUMENTS, SUPPLIER_STATUS } from '../lib/options';
import EmailLog from './EmailLog';
import { AskModal, Section, options, useStaffNames } from './records';
import { Button, Field, Results, StatusBadge, inputClass, useFeedback } from './ui';

const useOf = (name, supplierId) => {
  const source = useMemo(() => query(collection(db, name), where('supplierId', '==', supplierId)), [name, supplierId]);
  const live = useLive(source);
  return useMemo(() => ({ ...live, data: [...live.data].sort((a, b) => millis(b.createdAt) - millis(a.createdAt)) }), [live]);
};

function AddDocument({ supplierId, onClose }) {
  const { run, busy } = useFeedback();
  const [file, setFile] = useState(null);
  const [kind, setKind] = useState('licence');
  const [expiryDate, setExpiryDate] = useState('');
  const save = async (e) => {
    e.preventDefault();
    if (await run(() => uploadDocument(supplierId, file, { kind, expiryDate }), 'Document added. It still has to be checked.')) onClose();
  };
  return (
    <form onSubmit={save} className="p-4 rounded-xl border border-stone-300 bg-stone-50 grid sm:grid-cols-2 gap-3">
      <Field label="Kind of document">{(p) => <select {...p} value={kind} onChange={(e) => setKind(e.target.value)}>{options(SUPPLIER_DOCUMENTS).map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>}</Field>
      <Field label="Expiry date, if it has one">{(p) => <input {...p} type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />}</Field>
      <Field label="File" hint="PDF, JPEG or PNG, under 10 MB. Only the supplier team can open it." className="sm:col-span-2">{(p) => <input {...p} type="file" required accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files[0])} />}</Field>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" variant="primary" disabled={busy || !file}>{busy ? 'Uploading...' : 'Add document'}</Button><Button onClick={onClose}>Close</Button></div>
    </form>
  );
}

export function Documents({ supplierId }) {
  const { run, busy } = useFeedback();
  const nameOf = useStaffNames();
  const documents = useOf('supplierDocuments', supplierId);
  const [older, setOlder] = useState([]);
  const [adding, setAdding] = useState(false);
  const [checking, setChecking] = useState(null);
  useEffect(() => { listDocuments(supplierId).then(setOlder, console.error); }, [supplierId]);
  const known = new Set(documents.data.map((d) => d.path));
  const unlisted = older.filter((f) => !known.has(f.path));
  const open = (d) => run(() => downloadDocument(d), 'Document downloaded.');
  const expires = checking && ['licence', 'insurance'].includes(checking.document.kind);
  return (
    <Section title="Documents" action={!adding && <Button onClick={() => setAdding(true)}>Add document</Button>}>
      {adding && <AddDocument supplierId={supplierId} onClose={() => setAdding(false)} />}
      <Results state={documents} count={documents.data.length + unlisted.length} empty="No documents yet.">
        <ul className="space-y-2">
          {documents.data.map((d) => (
            <li key={d.id} className="p-3 rounded-xl border border-stone-200 space-y-2">
              <div className="flex flex-wrap justify-between gap-2"><button type="button" className="underline text-safari-800 font-semibold break-all text-left" onClick={() => open(d)}>{SUPPLIER_DOCUMENTS[d.kind]}: {d.fileName}</button><StatusBadge status={{ accepted: 'approved', refused: 'rejected' }[d.status] || 'pending'} label={DOCUMENT_STATUS[d.status]} /></div>
              <p className="text-xs text-stone-700">{d.sentBy === 'supplier' ? 'Sent by the supplier' : `Added by ${nameOf(d.uploadedBy)}`}, {formatDateTime(d.createdAt)}{d.expiryDate && ` · Expires ${formatDay(d.expiryDate)}`}{d.reviewedBy && ` · Checked by ${nameOf(d.reviewedBy)}`}{d.note && ` · ${d.note}`}</p>
              {d.status === 'received' && <div className="flex gap-2"><Button variant="success" disabled={busy} aria-label={`Accept ${d.fileName}`} onClick={() => setChecking({ document: d, status: 'accepted' })}>Accept</Button><Button disabled={busy} aria-label={`Refuse ${d.fileName}`} onClick={() => setChecking({ document: d, status: 'refused' })}>Refuse</Button></div>}
            </li>
          ))}
          {unlisted.map((f) => <li key={f.path}><button type="button" className="underline text-safari-800 break-all text-left" onClick={() => open(f)}>{f.fileName}</button> <span className="text-xs text-stone-600">(added before checks were recorded)</span></li>)}
        </ul>
      </Results>
      {checking && (
        <AskModal title={checking.status === 'accepted' ? 'Accept this document' : 'Refuse this document'} button={checking.status === 'accepted' ? 'Accept' : 'Refuse'} variant={checking.status === 'accepted' ? 'success' : 'danger'} success="Saved." onClose={() => setChecking(null)}
          message={checking.status === 'accepted' ? 'Accept only after you have opened it and checked the name, dates and issuer. This does not approve the supplier.' : 'The supplier sees the reason on their page.'}
          fields={checking.status === 'accepted'
            ? [...(expires ? [{ name: 'expiryDate', label: 'Expiry date on the document', type: 'date', required: true, initial: checking.document.expiryDate }] : []), { name: 'note', label: 'How did you check it?', maxLength: 500, wide: true }]
            : [{ name: 'note', label: 'Reason', type: 'textarea', required: true, maxLength: 500 }]}
          onSubmit={(v) => reviewSupplierDocument({ ...v, documentId: checking.document.id, status: checking.status })} />
      )}
    </Section>
  );
}

const KIND = { note: 'Staff note', contact: 'Contact', information: 'Information requested', status: 'Status', document: 'Document checked' };
export function SupplierHistory({ supplier }) {
  const nameOf = useStaffNames();
  const events = useOf('supplierEvents', supplier.id);
  const [dialog, setDialog] = useState(null);
  const [link, setLink] = useState('');
  const ask = supplier.informationRequest;
  const forms = {
    contact: {
      title: 'Record a contact', button: 'Save', success: 'Contact recorded.',
      fields: [
        { name: 'channel', label: 'Channel', type: 'select', required: true, initial: 'phone', options: options(CONTACT_CHANNELS).filter(([c]) => c !== 'note') },
        { name: 'direction', label: 'Who contacted whom', type: 'select', required: true, initial: 'out', options: [['out', 'We contacted them'], ['in', 'They contacted us']] },
        { name: 'body', label: 'What was said or agreed', type: 'textarea', required: true, maxLength: 3000 },
      ],
    },
    note: { title: 'Staff note', button: 'Save', success: 'Note saved.', fields: [{ name: 'body', label: 'Note', type: 'textarea', required: true, maxLength: 3000, hint: 'The supplier never sees this.' }] },
    information: {
      title: 'Ask for information', button: 'Create request', success: 'Request created. Send the link if email is not set up.', message: 'The supplier gets a private page where they can answer and send documents.',
      fields: [{ name: 'body', label: 'What do you need?', type: 'textarea', required: true, maxLength: 3000, hint: 'The supplier reads this text.' }],
    },
  };
  return (
    <Section title="Contact and status history" action={<span className="flex flex-wrap gap-2"><Button onClick={() => setDialog('contact')}>Record a contact</Button><Button onClick={() => setDialog('note')}>Add note</Button><Button onClick={() => setDialog('information')}>Ask for information</Button></span>}>
      {ask && <p className={`p-3 rounded-xl border ${ask.status === 'open' ? 'bg-amber-50 border-amber-200' : 'bg-stone-50 border-stone-200'}`}>{ask.status === 'open' ? `Waiting for an answer since ${formatDateTime(ask.askedAt)}.` : `Answered ${formatDateTime(ask.answeredAt)}.`} {ask.status === 'open' && ask.email !== 'sent' && (['not_configured', 'no_address', undefined].includes(ask.email) ? 'The request was not emailed, so send the link yourself.' : 'The email did not go out at once. See below what happened to it before you send the link yourself.')}</p>}
      {link && <label className="block text-xs font-bold">Private link for this supplier<input readOnly className={`${inputClass} mt-1`} value={link} onFocus={(e) => e.target.select()} /></label>}
      <EmailLog relatedId={supplier.id} area="suppliers" />
      <Results state={events} count={events.data.length} empty="Nothing recorded yet.">
        <ol className="space-y-2">{events.data.map((e) => (
          <li key={e.id} className={`p-3 rounded-xl border ${e.direction === 'in' ? 'bg-amber-50 border-amber-200' : 'bg-stone-50 border-stone-200'}`}>
            <p className="text-xs font-semibold text-stone-700">{e.kind === 'status' ? `${e.from ? `${SUPPLIER_STATUS[e.from]} to ` : ''}${SUPPLIER_STATUS[e.to]}` : KIND[e.kind]}{e.channel && ` · ${CONTACT_CHANNELS[e.channel] || 'Website'}`}{e.direction === 'in' && ' · from the supplier'} · {formatDateTime(e.createdAt)}{e.by && ` · ${nameOf(e.by)}`}</p>
            {e.body && <p className="mt-1 whitespace-pre-line break-words">{e.body}</p>}
          </li>
        ))}</ol>
      </Results>
      {dialog && <AskModal {...forms[dialog]} onClose={() => setDialog(null)} onSubmit={async (v) => { const r = await supplierContact({ ...v, supplierId: supplier.id, kind: dialog }); if (r.link) setLink(r.link); }} />}
    </Section>
  );
}
