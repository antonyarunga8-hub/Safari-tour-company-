import { useMemo, useState } from 'react';
import { collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useData, useLive } from '../hooks/useData';
import { useAuth } from '../hooks/useAuth';
import { eraseCustomer, logInteraction } from '../lib/api';
import { formatDateTime, millis, money, phoneDigits } from '../lib/format';
import { CONTACT_CHANNELS, LEAD_SOURCES, LEAD_STAGES } from '../lib/options';
import { AskModal, OpenLink, RecordModal, Section, options, useStaffNames } from './records';
import { Button, Results, StatusBadge } from './ui';

export const CUSTOMER_FIELDS = [
  { name: 'name', label: 'Name', required: true, maxLength: 100 },
  { name: 'country', label: 'Country', maxLength: 80 },
  { name: 'email', label: 'Email address', type: 'email', maxLength: 254 },
  { name: 'phone', label: 'Phone number', type: 'tel', maxLength: 20, hint: 'With country code, for example +254 700 000 000.' },
  { name: 'source', label: 'First contact through', type: 'select', required: true, options: options(LEAD_SOURCES) },
  { name: 'ownerUid', label: 'Looked after by', type: 'staff', area: 'sales' },
  { name: 'tags', label: 'Tags', type: 'lines', hint: 'One per line, for example "family" or "honeymoon".' },
  { name: 'marketingConsent', label: 'Agreed to receive marketing', type: 'checkbox', wide: true, hint: 'Tick only if the customer said so.' },
  { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 5000 },
];

/** Everything said to or by a customer, newest first. */
export function History({ customerId }) {
  const nameOf = useStaffNames();
  const source = useMemo(() => query(collection(db, 'interactions'), where('customerId', '==', customerId)), [customerId]);
  const live = useLive(source);
  const entries = [...live.data].sort((a, b) => millis(b.createdAt) - millis(a.createdAt));
  const WHO = { in: 'From customer', out: 'To customer', internal: 'Staff note' };
  return (
    <Results state={live} count={entries.length} empty="No contact recorded yet.">
      <ol className="space-y-3">
        {entries.map((e) => (
          <li key={e.id} className={`p-3 rounded-xl border ${e.direction === 'in' ? 'bg-amber-50 border-amber-200' : 'bg-stone-50 border-stone-200'}`}>
            <p className="text-xs text-stone-700 font-semibold">{WHO[e.direction]} · {e.channel === 'website' ? 'Website' : CONTACT_CHANNELS[e.channel]} · {formatDateTime(e.createdAt)}{e.by && ` · ${nameOf(e.by)}`}</p>
            <p className="mt-1 whitespace-pre-line break-words">{e.summary}</p>
          </li>
        ))}
      </ol>
    </Results>
  );
}

export function LogContact({ customerId, leadId, onClose }) {
  return (
    <AskModal title="Record a contact" button="Save" success="Contact recorded." onClose={onClose}
      onSubmit={(values) => logInteraction({ ...values, customerId, leadId })}
      fields={[
        { name: 'channel', label: 'Channel', type: 'select', required: true, initial: 'phone', options: options(CONTACT_CHANNELS) },
        { name: 'direction', label: 'Who contacted whom', type: 'select', required: true, initial: 'out', options: [['out', 'We contacted the customer'], ['in', 'The customer contacted us'], ['internal', 'Note for staff only']] },
        { name: 'summary', label: 'What was said or agreed', type: 'textarea', required: true, maxLength: 3000 },
        ...(leadId ? [{ name: 'nextFollowUp', label: 'Next follow-up', type: 'date' }] : []),
      ]} />
  );
}

export default function CustomerModal({ customer, leads, others = [], onClose, onSaved, onMerge }) {
  const { bookings } = useData();
  const { can, isAdmin } = useAuth();
  const [dialog, setDialog] = useState(null);
  const [logging, setLogging] = useState(false);
  if (!customer) return <RecordModal type="customers" title="New customer" fields={CUSTOMER_FIELDS} defaults={{ source: 'phone' }} onClose={onClose} onSaved={onSaved} success="Customer saved." />;
  const digits = phoneDigits(customer.phone);
  // Bookings carry the customer's id. Older ones are matched by address or phone.
  const trips = bookings.data.filter((b) => (b.customerId ? b.customerId === customer.id : ((customer.email && b.email.toLowerCase() === customer.email) || (!b.email && digits && phoneDigits(b.phone) === digits))));
  const theirs = leads.filter((l) => l.customerId === customer.id);
  return (
    <>
      <RecordModal type="customers" title={customer.name} size="max-w-3xl" record={customer} fields={CUSTOMER_FIELDS} onClose={onClose} success="Customer saved."
        subtitle={<span className="flex flex-wrap gap-4">{customer.phone && <OpenLink href={`#care/new:${customer.id}`}>WhatsApp conversation</OpenLink>}{customer.email && <OpenLink href={`mailto:${customer.email}`}>Email</OpenLink>}</span>}
        remove={{ name: customer.name, message: 'The profile, leads, contact history and conversations will be removed permanently. Bookings and website messages stay until you delete them on their own pages.' }}>
        <Section title={`Leads (${theirs.length})`} action={<OpenLink href={`#leads/new:${customer.id}`}>New lead</OpenLink>}>
          <ul className="space-y-2">{theirs.map((l) => <li key={l.id} className="flex items-center justify-between gap-3"><OpenLink href={`#leads/${l.id}`}>{l.title}</OpenLink><StatusBadge status={l.stage} label={LEAD_STAGES[l.stage]} /></li>)}</ul>
        </Section>
        <Section title={`Bookings and quotes (${trips.length})`}>
          <ul className="space-y-2">{trips.map((b) => <li key={b.id} className="flex items-center justify-between gap-3"><span><OpenLink href={`#bookings/${b.id}`}>{b.reference}</OpenLink> {b.title}, {b.dates}{b.totalPrice ? `, ${money(b.totalPrice)}` : ''}</span><StatusBadge status={b.status} /></li>)}</ul>
        </Section>
        {(customer.otherEmails?.length > 0 || customer.otherPhones?.length > 0) && <Section title="Also known by"><p>{[...(customer.otherEmails || []), ...(customer.otherPhones || []).map((p) => `+${p}`)].join(', ')}</p></Section>}
        <Section title="Contact history" action={<Button onClick={() => setLogging(true)}>Record a contact</Button>}><History customerId={customer.id} /></Section>
        {can('manager') && (
          <Section title="Data">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setDialog('merge')}>Merge with another profile</Button>
              {isAdmin && <Button onClick={() => setDialog('erase')}>Erase on request</Button>}
            </div>
          </Section>
        )}
      </RecordModal>
      {dialog === 'merge' && <AskModal title="Choose the other profile" button="Compare" success="Compare the two profiles." onClose={() => setDialog(null)}
        fields={[{ name: 'other', label: 'Customer', type: 'select', required: true, wide: true, options: others.filter((c) => c.id !== customer.id).map((c) => [c.id, `${c.name} (${c.email || c.phone})`]) }]}
        onSubmit={async (v) => onMerge(others.find((c) => c.id === v.other))} />}
      {dialog === 'erase' && <AskModal title="Erase this person" button="Erase permanently" variant="danger" success="The person was erased." onClose={() => setDialog(null)}
        message="Use this when someone asks you to delete their data. The profile, leads, messages, notes and newsletter address are removed for good. Finished and cancelled bookings stay for your accounts, without a name or contact details. Open bookings have to be finished or cancelled first. A website account has to be deleted by the person or in the Firebase console."
        fields={[{ name: 'confirmName', label: `Type "${customer.name}" to confirm`, required: true, wide: true }]}
        onSubmit={async (v) => { await eraseCustomer({ ...v, customerId: customer.id }); onClose(); }} />}
      {logging && <LogContact customerId={customer.id} onClose={() => setLogging(false)} />}
    </>
  );
}
