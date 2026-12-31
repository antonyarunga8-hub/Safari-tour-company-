import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { amendBooking, declineRequest, deleteRecord, sendQuote, tripLink, updateBooking } from '../lib/api';
import { addDays, formatDateTime, formatDay, money, today, TRANSITIONS } from '../lib/format';
import { ACCEPTED_BY, QUOTE_STATUS, REQUEST_STATUS } from '../lib/options';
import { BookingServices } from '../pages/Suppliers';
import BookingMoney from './BookingMoney';
import EmailLog from './EmailLog';
import { AskModal, OpenLink, Section, StaffSelect, options } from './records';
import TaskModal from './TaskModal';
import { Alert, Button, Field, Modal, StatusBadge, useFeedback } from './ui';

const ACTIONS = {
  confirmed: { label: 'Confirm', variant: 'success', done: 'Booking confirmed.' },
  completed: { label: 'Mark completed', variant: 'info', done: 'Booking marked as completed.' },
  cancelled: { label: 'Cancel booking', variant: 'danger', done: 'Booking cancelled.' },
};
const ROOMS = { luxury: 'Luxury safari tented camp', lodge: 'Premium safari lodge', 'mid-range': 'Classic mid-range lodge' };
const EMAIL_STATUS = { sent: 'Handed to the email service', queued: 'Waiting to be tried again', failed: 'Not accepted by the email service', blocked: 'Not sent: this address does not take our email', not_configured: 'Not sent (email is not set up)', no_address: 'Not sent (no address)' };
const HISTORY = {
  received: 'Request received', quote_sent: 'Quote sent', quote_accepted: 'Quote accepted', quote_declined: 'Quote declined', changed: 'Details changed', change_asked: 'Customer asked for a change', cancel_asked: 'Customer asked to cancel',
  request_declined: 'Request declined', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled',
};
const VISIBLE = 'The customer can read this.';

function Facts({ items }) {
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {items.filter(([, value]) => value).map(([label, value]) => (
        <div key={label} className="p-3 bg-stone-50 rounded-xl border border-stone-200 min-w-0">
          <dt className="text-xs text-stone-600">{label}</dt>
          <dd className="font-semibold text-stone-900 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Other confirmed trips on the same safari and dates, so nobody confirms without looking. */
function Availability({ booking }) {
  const { packages, bookings } = useData();
  const pkg = packages.data.find((p) => p.id === booking.packageId);
  if (!booking.startDate) return null;
  const end = booking.endDate || booking.startDate;
  const same = bookings.data.filter((b) => b.id !== booking.id && b.packageId === booking.packageId && b.status === 'confirmed' && b.startDate <= end && (b.endDate || b.startDate) >= booking.startDate);
  const taken = same.reduce((sum, b) => sum + (b.guests || 0), 0);
  const closed = (pkg?.unavailable || []).find((p) => p.from <= end && p.to >= booking.startDate);
  return (
    <Section title="Availability on these dates">
      {closed && <Alert>This safari is closed from {formatDay(closed.from)} to {formatDay(closed.to)}{closed.note && ` (${closed.note})`}.</Alert>}
      <p>{same.length === 0 ? 'No other confirmed trips on this safari.' : `${same.length} other confirmed trip${same.length === 1 ? '' : 's'} with ${taken} travellers.`} {pkg?.capacity ? `Limit: ${pkg.capacity}. This trip has ${booking.guests || 0}.` : 'No limit is set for this safari, so check guides, vehicles and lodges yourself.'}</p>
      {same.length > 0 && <ul className="space-y-1">{same.map((b) => <li key={b.id}><OpenLink href={`#bookings/${b.id}`}>{b.reference}</OpenLink> {b.dates}, {b.guests} travellers</li>)}</ul>}
    </Section>
  );
}

function useTravellers(id) {
  const [travellers, setTravellers] = useState(null);
  useEffect(() => onSnapshot(doc(db, 'bookingTravellers', id), (snap) => setTravellers(snap.data() || null), console.error), [id]);
  return travellers;
}

export default function BookingDetailModal({ id, onClose }) {
  const { bookings, packages } = useData();
  const { run, confirm, busy } = useFeedback();
  const { isAdmin, can } = useAuth();
  const booking = bookings.data.find((b) => b.id === id);
  const travellers = useTravellers(id);
  const [note, setNote] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [link, setLink] = useState('');

  useEffect(() => onSnapshot(doc(db, 'bookingNotes', id), (snap) => setNote(snap.data()?.note || ''), () => setNote('')), [id]);

  if (!booking) {
    return <Modal title="Booking" onClose={onClose}>{bookings.loading ? 'Loading...' : <Alert>This booking no longer exists.</Alert>}</Modal>;
  }

  const sales = can('sales');
  const isQuote = booking.type === 'quote';
  const { quote, changeRequest: asked } = booking;
  const isOpen = ['pending', 'confirmed'].includes(booking.status);
  const agreed = !isQuote || quote?.status === 'accepted';
  const pkg = packages.data.find((p) => p.id === booking.packageId);
  const change = (status) => {
    if (status === 'cancelled') { setDialog('cancel'); return; }
    if (status === 'confirmed' && !agreed) { setDialog('agreed'); return; }
    const { label, variant, done } = ACTIONS[status];
    confirm({
      title: `${label}: ${booking.reference}`,
      message: `${booking.name}, ${booking.title}, ${booking.dates}. ${status === 'confirmed' ? 'Confirm only after checking availability.' : 'This cannot be reversed.'} The customer is emailed if email is set up.`,
      button: label, variant, success: done, action: () => updateBooking(id, { status }),
    });
  };
  const remove = () => confirm({
    title: `Delete ${booking.reference}?`,
    message: `The booking for ${booking.name} will be removed permanently. To stop a trip but keep its history, cancel it instead.`,
    button: 'Delete permanently', success: 'Booking deleted.',
    action: async () => { await deleteRecord('bookings', id); onClose(); },
  });
  const showLink = () => run(async () => setLink((await tripLink(id)).link), 'The private link is shown below.');
  const replaceLink = () => confirm({
    title: 'Replace the private link?', message: 'Use this if the link reached the wrong person. The old link stops working at once, so send the customer the new one.',
    button: 'Replace link', success: 'The old link no longer works. The new one is shown below.', action: async () => setLink((await tripLink(id, true)).link),
  });
  const history = [...(booking.history || [])].reverse();

  const dialogs = {
    quote: {
      title: quote ? 'Send a new quote' : 'Send a quote', button: 'Send quote', success: 'Quote sent to the customer\'s page.',
      message: 'The customer sees this on their private page and can accept or decline it. It is also emailed if email is set up. Accepting does not confirm the trip: you do that after checking availability.',
      fields: [
        { name: 'totalPrice', label: 'Total for the group (USD)', type: 'number', required: true, min: 1, step: '0.01', initial: booking.totalPrice },
        { name: 'validUntil', label: 'Open until', type: 'date', required: true, min: today(), initial: addDays(today(), 7) },
        { name: 'message', label: 'Message', type: 'textarea', maxLength: 3000, hint: 'What is included, and anything you changed from the request.' },
      ],
      onSubmit: async (v) => setLink((await sendQuote({ ...v, bookingId: id })).link),
    },
    change: {
      title: 'Change the trip', button: 'Save changes', success: 'The trip was changed.', message: `The customer is emailed if email is set up.${isQuote && quote?.status === 'sent' ? ' The open quote ends, so send a new one afterwards.' : ''}`,
      fields: [
        // Once the trip has started its first day stays, but the group can still change.
        ...(booking.startDate && booking.startDate <= today() ? [] : [{ name: 'startDate', label: 'First day', type: 'date', min: addDays(today(), 1), initial: asked?.status === 'open' && asked.startDate ? asked.startDate : booking.startDate }]),
        { name: 'guests', label: 'Travellers', type: 'number', min: 1, max: 50, step: 1, initial: asked?.status === 'open' && asked.guests ? asked.guests : booking.guests },
        { name: 'roomType', label: 'Accommodation', type: 'select', required: true, options: options(ROOMS), initial: booking.roomType },
        ...((pkg?.extras || []).length || (booking.extras || []).length ? [{ name: 'extras', label: 'Optional extras', type: 'checks', options: [...new Set([...(pkg?.extras || []), ...(booking.extras || [])].map((e) => e.name))].map((n) => [n, n]), initial: (booking.extras || []).map((e) => e.name) }] : []),
        ...(isQuote
          // A quoted total cannot be recalculated, so staff check it. Before confirmation a new quote sets it.
          ? (booking.status === 'confirmed' ? [{ name: 'totalPrice', label: 'New total (USD)', type: 'number', min: 1, step: '0.01', required: true, initial: booking.totalPrice, hint: 'This was a custom quote, so the total does not change by itself. Correct it if the price is different.' }] : [])
          : [{ name: 'totalPrice', label: 'New total (USD)', type: 'number', min: 1, step: '0.01', hint: 'Leave empty to calculate it from the price per person and the extras.' }]),
        { name: 'reason', label: 'What changed', type: 'textarea', required: true, maxLength: 500, hint: VISIBLE },
      ],
      onSubmit: (v) => amendBooking({ ...Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null)), bookingId: id }),
    },
    decline: { title: 'Say no to this request', button: 'Send answer', success: 'Answer saved.', fields: [{ name: 'answer', label: 'Answer to the customer', type: 'textarea', required: true, maxLength: 1000, hint: VISIBLE }], onSubmit: (v) => declineRequest({ ...v, bookingId: id }) },
    cancel: {
      title: `Cancel ${booking.reference}`, button: 'Cancel booking', variant: 'danger', success: 'Booking cancelled.', message: `${booking.name}, ${booking.title}, ${booking.dates}. This cannot be reversed. The customer is emailed if email is set up.`,
      fields: [{ name: 'reason', label: 'Reason', type: 'textarea', maxLength: 500, hint: VISIBLE }], onSubmit: (v) => updateBooking(id, { ...v, status: 'cancelled' }),
    },
    agreed: {
      title: `Confirm ${booking.reference}`, button: 'Confirm', variant: 'success', success: 'Booking confirmed.', message: 'The customer has not accepted a quote on their page. If they agreed another way, record it here. Confirm only after checking availability.',
      fields: [
        { name: 'totalPrice', label: 'Agreed total (USD)', type: 'number', required: true, min: 1, step: '0.01', initial: booking.totalPrice },
        { name: 'acceptedBy', label: 'How did the customer accept?', type: 'select', required: true, options: options(ACCEPTED_BY) },
      ],
      onSubmit: (v) => updateBooking(id, { ...v, status: 'confirmed' }),
    },
    trip: {
      title: 'Trip information', button: 'Save', success: 'Trip information saved.', message: 'Customers see this on their trip page once the booking is confirmed.',
      fields: [
        { name: 'meetingPoint', label: 'Meeting point', maxLength: 300, wide: true }, { name: 'pickupTime', label: 'Pick-up time', maxLength: 60 },
        { name: 'contactName', label: 'Contact during the trip', maxLength: 100 }, { name: 'contactPhone', label: 'Phone during the trip', type: 'tel', maxLength: 20 },
        { name: 'accommodation', label: 'Where they stay', type: 'textarea', maxLength: 1500 }, { name: 'notes', label: 'Good to know', type: 'textarea', maxLength: 3000 },
      ].map((f) => ({ ...f, initial: booking.tripInfo?.[f.name] })),
      onSubmit: (v) => updateBooking(id, { tripInfo: v }),
    },
  };

  return (
    <>
      <Modal
        title={isQuote ? 'Quote request' : 'Booking'}
        subtitle={<span className="flex flex-wrap items-center gap-3"><span className="font-mono">{booking.reference}</span><StatusBadge status={booking.status} />{quote && <StatusBadge status={quote.status === 'sent' ? 'in_review' : quote.status === 'accepted' ? 'approved' : quote.status} label={`Quote: ${QUOTE_STATUS[quote.status]}`} />}{sales && booking.customerId && <OpenLink href={`#customers/${booking.customerId}`}>Customer profile</OpenLink>}</span>}
        size="max-w-3xl"
        onClose={onClose}
        footer={sales && (
          <>
            {isAdmin && <Button className="mr-auto" onClick={remove}>Delete</Button>}
            {isOpen && <Button onClick={() => setDialog('change')}>Change trip</Button>}
            {isQuote && booking.status === 'pending' && <Button variant="primary" onClick={() => setDialog('quote')}>{quote ? 'Send a new quote' : 'Send quote'}</Button>}
            {TRANSITIONS[booking.status].map((status) => <Button key={status} variant={ACTIONS[status].variant} disabled={busy} onClick={() => change(status)}>{ACTIONS[status].label}</Button>)}
          </>
        )}
      >
        {asked?.status === 'open' && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
            <p className="font-bold">The customer asked to {asked.kind === 'cancel' ? 'cancel this trip' : 'change this trip'}</p>
            {asked.message && <p className="whitespace-pre-line break-words">{asked.message}</p>}
            {(asked.startDate || asked.guests) && <p>{[asked.startDate && `New first day: ${formatDay(asked.startDate)}`, asked.guests && `Travellers: ${asked.guests}`].filter(Boolean).join('. ')}.</p>}
            {sales && <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={() => setDialog(asked.kind === 'cancel' ? 'cancel' : 'change')}>{asked.kind === 'cancel' ? 'Agree and cancel' : 'Agree and change'}</Button><Button onClick={() => setDialog('decline')}>Say no</Button></div>}
          </div>
        )}
        <Facts items={[
          ['Safari', booking.title],
          ['Customer', booking.name],
          ['Email', booking.email && <a className="underline text-safari-800" href={`mailto:${booking.email}`}>{booking.email}</a>],
          ['Phone', booking.phone && <a className="underline text-safari-800" href={`tel:${booking.phone.replace(/[^+\d]/g, '')}`}>{booking.phone}</a>],
          ['Dates', booking.dates],
          ['Travellers', booking.guests],
          ['Accommodation', ROOMS[booking.roomType] || booking.roomType],
          ['Optional extras', (booking.extras || []).map((e) => `${e.name} (${money(e.totalUsd)})`).join(', ')],
          [isQuote ? 'Quoted total' : 'Total at published price', booking.totalPrice ? money(booking.totalPrice) : 'Not priced yet'],
          ['Quote open until', quote?.status === 'sent' && `${formatDay(quote.validUntil)}${quote.validUntil < today() ? ' (ended)' : ''}`],
          ['Quote accepted', quote?.status === 'accepted' && (ACCEPTED_BY[quote.acceptedBy] || 'On the customer\'s page')],
          ['Last request', asked && asked.status !== 'open' && `${asked.kind === 'cancel' ? 'Cancel' : 'Change'}: ${REQUEST_STATUS[asked.status].toLowerCase()}`],
          ['Received', formatDateTime(booking.createdAt)],
          ['Email to customer on receipt', EMAIL_STATUS[booking.notifications?.customer]],
        ]} />

        {booking.specialRequests && (
          <div>
            <h3 className="text-xs font-bold text-stone-700 mb-1.5">Special requests</h3>
            <p className="p-3 rounded-xl bg-amber-50 border border-amber-200 whitespace-pre-line break-words">{booking.specialRequests}</p>
          </div>
        )}

        {sales && (
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Looked after by" className="min-w-[14rem]">{(p) => <StaffSelect {...p} area="sales" disabled={busy} value={booking.ownerUid || ''} onChange={(e) => run(() => updateBooking(id, { ownerUid: e.target.value || null }), 'Owner saved.')} />}</Field>
            <Button disabled={busy} onClick={showLink}>Customer's private link</Button>
            {link && <Button disabled={busy} onClick={replaceLink}>Replace link</Button>}
            <Button onClick={() => setDialog('task')}>Add task</Button>
          </div>
        )}
        {link && <Field label="Private link for this customer" hint="Send it only to them. Anyone with the link can see the trip and answer the quote.">{(p) => <input {...p} readOnly value={link} onFocus={(e) => e.target.select()} />}</Field>}

        {booking.status === 'pending' && <Availability booking={booking} />}

        {['confirmed', 'completed'].includes(booking.status) && (
          <Section title="Trip information for the customer" action={booking.status === 'confirmed' && <Button onClick={() => setDialog('trip')}>{booking.tripInfo ? 'Change' : 'Add'}</Button>}>
            {booking.tripInfo ? <Facts items={dialogs.trip.fields.map((f) => [f.label, f.initial])} /> : <p className="text-stone-600">Nothing yet. Add the meeting point, times and contact before departure.</p>}
          </Section>
        )}
        {isOpen && (
          <Section title="Travellers">
            {travellers ? (
              <>
                <ul className="space-y-1">{(travellers.people || []).map((p, i) => <li key={i}><strong>{p.name}</strong>{p.ageGroup === 'child' && ' (child)'}{p.nationality && `, ${p.nationality}`}{p.needs && <span className="block text-amber-900">{p.needs}</span>}</li>)}</ul>
                <Facts items={[['Emergency contact', [travellers.emergencyName, travellers.emergencyPhone].filter(Boolean).join(', ')], ['Arrival', travellers.arrival]]} />
              </>
            ) : <p className="text-stone-600">The customer has not added them yet. They can do it on their private page.</p>}
          </Section>
        )}

        {sales && (
          <form onSubmit={(e) => { e.preventDefault(); run(() => updateBooking(id, { adminNote: note }), 'Note saved.'); }}>
            <Field label="Staff note" hint="Only the sales and operations teams can see this.">
              {(p) => <textarea {...p} rows="3" maxLength="2000" disabled={note === null} value={note || ''} onChange={(e) => setNote(e.target.value)} />}
            </Field>
            <Button type="submit" disabled={busy || note === null} className="mt-2">Save note</Button>
          </form>
        )}
        {!sales && note && <Section title="Staff note"><p className="whitespace-pre-line">{note}</p></Section>}
        {sales && <BookingMoney booking={booking} />}
        <BookingServices booking={booking} />
        <EmailLog relatedId={id} area="sales" />
        {history.length > 0 && (
          <Section title="History">
            <ol className="space-y-2">{history.map((h, i) => (
              <li key={i} className="flex flex-wrap gap-x-3"><strong>{HISTORY[h.type] || h.type}</strong><span className="text-stone-600">{formatDateTime(h.at)}, {h.by === 'customer' ? 'by the customer' : 'by staff'}{h.total ? `, ${money(h.total)}` : ''}{h.via && `, ${ACCEPTED_BY[h.via]?.toLowerCase()}`}</span>{h.note && <span className="w-full">{h.note}</span>}</li>
            ))}</ol>
          </Section>
        )}
      </Modal>
      {dialogs[dialog] && <AskModal key={dialog} {...dialogs[dialog]} onClose={() => setDialog(null)} />}
      {dialog === 'task' && <TaskModal defaults={{ area: 'sales', relatedType: 'bookings', relatedId: id, assigneeUid: booking.ownerUid || '' }} onClose={() => setDialog(null)} />}
    </>
  );
}
