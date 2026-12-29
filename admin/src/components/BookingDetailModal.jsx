import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useData } from '../hooks/useData';
import { deleteRecord, updateBooking } from '../lib/api';
import { formatDateTime, money, TRANSITIONS } from '../lib/format';
import { BookingServices } from '../pages/Suppliers';
import { useAuth } from '../hooks/useAuth';
import { Alert, Button, Field, Modal, StatusBadge, useFeedback } from './ui';

const ACTIONS = {
  confirmed: { label: 'Confirm', variant: 'success', done: 'Booking confirmed.' },
  completed: { label: 'Mark completed', variant: 'info', done: 'Booking marked as completed.' },
  cancelled: { label: 'Cancel booking', variant: 'danger', done: 'Booking cancelled.' },
};
const ROOMS = { luxury: 'Luxury safari tented camp', lodge: 'Premium safari lodge', 'mid-range': 'Classic mid-range lodge' };
const EMAIL_STATUS = { sent: 'Sent', failed: 'Failed to send', not_configured: 'Not sent (email is not set up)' };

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

export default function BookingDetailModal({ id, onClose }) {
  const { bookings } = useData();
  const { run, confirm, busy } = useFeedback();
  const booking = bookings.data.find((b) => b.id === id);
  const [price, setPrice] = useState('');
  const [note, setNote] = useState(null);
  const { isAdmin } = useAuth();

  useEffect(() => onSnapshot(doc(db, 'bookingNotes', id), (snap) => setNote(snap.data()?.note || ''), () => setNote('')), [id]);

  if (!booking) {
    return <Modal title="Booking" onClose={onClose}>{bookings.loading ? 'Loading...' : <Alert>This booking no longer exists.</Alert>}</Modal>;
  }

  const isQuote = booking.type === 'quote';
  const canPrice = isQuote && booking.status === 'pending';
  const quoted = Number(price) || booking.totalPrice;
  const change = (status) => {
    const { label, variant, done } = ACTIONS[status];
    confirm({
      title: `${label}: ${booking.reference}`,
      message: `${booking.name}, ${booking.title}, ${booking.dates}. ${status === 'confirmed' ? 'Confirm only after checking availability.' : 'This cannot be reversed.'} The customer is emailed if email is set up.`,
      button: label,
      variant,
      success: done,
      action: () => updateBooking(id, { status, ...(canPrice && Number(price) ? { totalPrice: Number(price) } : {}) }),
    });
  };
  const remove = () => confirm({
    title: `Delete ${booking.reference}?`,
    message: `The booking for ${booking.name} will be removed permanently. To stop a trip but keep its history, cancel it instead.`,
    button: 'Delete permanently',
    success: 'Booking deleted.',
    action: async () => { await deleteRecord('bookings', id); onClose(); },
  });

  return (
    <Modal
      title={isQuote ? 'Quote request' : 'Booking'}
      subtitle={<span className="flex items-center gap-2"><span className="font-mono">{booking.reference}</span><StatusBadge status={booking.status} /></span>}
      size="max-w-2xl"
      onClose={onClose}
      footer={(
        <>
          {isAdmin && <Button className="mr-auto" onClick={remove}>Delete</Button>}
          {TRANSITIONS[booking.status].map((status) => (
            <Button key={status} variant={ACTIONS[status].variant} disabled={busy || (status === 'confirmed' && isQuote && !quoted)} onClick={() => change(status)}>{ACTIONS[status].label}</Button>
          ))}
        </>
      )}
    >
      <Facts items={[
        ['Safari', booking.title],
        ['Customer', booking.name],
        ['Email', booking.email && <a className="underline text-safari-800" href={`mailto:${booking.email}`}>{booking.email}</a>],
        ['Phone', booking.phone && <a className="underline text-safari-800" href={`tel:${booking.phone.replace(/[^+\d]/g, '')}`}>{booking.phone}</a>],
        ['Dates', booking.dates],
        ['Travellers', booking.guests],
        ['Accommodation', ROOMS[booking.roomType] || booking.roomType],
        [isQuote ? 'Quoted total' : 'Total at published price', booking.totalPrice ? money(booking.totalPrice) : 'Not priced yet'],
        ['Received', formatDateTime(booking.createdAt)],
        ['Email to customer on receipt', EMAIL_STATUS[booking.notifications?.customer]],
      ]} />

      {booking.specialRequests && (
        <div>
          <h3 className="text-xs font-bold text-stone-700 mb-1.5">Special requests</h3>
          <p className="p-3 rounded-xl bg-amber-50 border border-amber-200 whitespace-pre-line break-words">{booking.specialRequests}</p>
        </div>
      )}

      {canPrice && (
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => updateBooking(id, { totalPrice: Number(price) }), 'Quoted total saved.'); }}>
          <Field label="Quoted total (USD)" hint="A quote needs a total before it can be confirmed." className="flex-1">
            {(p) => <input {...p} type="number" min="1" step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} placeholder={booking.totalPrice || ''} />}
          </Field>
          <Button type="submit" disabled={busy || !Number(price)} className="mb-5">Save total</Button>
        </form>
      )}

      <form onSubmit={(e) => { e.preventDefault(); run(() => updateBooking(id, { adminNote: note }), 'Note saved.'); }}>
        <Field label="Staff note" hint="Only the sales team and administrators can see this.">
          {(p) => <textarea {...p} rows="3" maxLength="2000" disabled={note === null} value={note || ''} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        <Button type="submit" disabled={busy || note === null} className="mt-2">Save note</Button>
      </form>
      <BookingServices booking={booking} />
    </Modal>
  );
}
