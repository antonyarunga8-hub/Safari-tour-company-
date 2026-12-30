import { useMemo, useState } from 'react';
import { collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useLive, useSetting } from '../hooks/useData';
import { recordPayment, refundAction } from '../lib/api';
import { formatDay, money, today } from '../lib/format';
import { balance } from '../lib/money';
import { CURRENCIES, PAY_METHODS, PAYMENT_STATUS, REFUND_STATUS } from '../lib/options';
import { AskModal, Section, options } from './records';
import { Button, StatusBadge } from './ui';

export const PAYMENT_COLOR = { recorded: 'published', void: 'cancelled', requested: 'requested', approved: 'verified', declined: 'declined', paid: 'published' };
export const movement = (name) => [
  { name: 'method', label: 'Method', type: 'select', required: true, options: options(PAY_METHODS) },
  { name: 'currency', label: 'Currency', type: 'select', required: true, options: options(CURRENCIES), initial: 'USD' },
  { name: 'amount', label: `Amount ${name}`, type: 'number', required: true, min: 0.01, step: '0.01' },
  { name: 'reference', label: 'Bank, M-Pesa or receipt number', required: true, maxLength: 80 },
];
const filled = (v) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== ''));

/** Money staff received or returned for one booking. Hidden until payment records are switched on. */
export default function BookingMoney({ booking }) {
  const finance = useSetting('finance');
  const on = finance?.records === true;
  const [paymentSource, refundSource] = useMemo(() => ['payments', 'refunds'].map((name) => (on ? query(collection(db, name), where('bookingId', '==', booking.id)) : null)), [on, booking.id]);
  const payments = useLive(paymentSource);
  const refunds = useLive(refundSource);
  const [dialog, setDialog] = useState(null);
  if (!on) return null;
  const sums = balance(payments.data, refunds.data, booking.totalPrice);
  const dialogs = {
    payment: {
      title: 'Record money received', button: 'Save record', success: 'Payment recorded.', message: 'Write down only money that has arrived. This does not take a payment, confirm the trip or tell the customer.',
      fields: [...movement('received'), { name: 'amountUsd', label: 'Value in USD', type: 'number', min: 0.01, step: '0.01', hint: 'Only for another currency: the dollar value you agreed.' }, { name: 'receivedOn', label: 'Date received', type: 'date', required: true, max: today(), initial: today() }, { name: 'note', label: 'Note', maxLength: 300, wide: true }],
      onSubmit: (v) => recordPayment({ ...filled(v), bookingId: booking.id }),
    },
    refund: {
      title: 'Ask for a refund', button: 'Ask a manager', success: 'A manager has to approve it.', message: `At most ${money(sums.refundable)}. This sends no money and no message to the customer.`,
      fields: [{ name: 'amountUsd', label: 'Refund (USD)', type: 'number', required: true, min: 0.01, max: sums.refundable, step: '0.01', initial: sums.refundable }, { name: 'reason', label: 'Reason', type: 'textarea', required: true, maxLength: 500 }],
      onSubmit: (v) => refundAction({ ...v, action: 'request', bookingId: booking.id }),
    },
  };
  return (
    <Section title="Payment records" action={<span className="flex flex-wrap gap-2"><Button onClick={() => setDialog('payment')}>Record payment</Button>{sums.refundable > 0 && <Button onClick={() => setDialog('refund')}>Ask for a refund</Button>}</span>}>
      <p>Received {money(sums.received)}{sums.returned > 0 && `, returned ${money(sums.returned)}`}{sums.promised > 0 && `, refunds waiting ${money(sums.promised)}`}. {sums.due === null ? 'The trip has no price yet.' : sums.due < 0 ? `${money(-sums.due)} more than the price.` : `Still open: ${money(sums.due)}.`}</p>
      <ul className="space-y-2">
        {payments.data.map((p) => <li key={p.id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex flex-wrap items-center gap-3"><span className="flex-1 min-w-[12rem]"><strong>{p.currency} {p.amount.toLocaleString('en-US')}</strong> by {PAY_METHODS[p.method]?.toLowerCase()}, {formatDay(p.receivedOn)}<span className="block text-xs text-stone-700 break-all">{p.reference}{p.note && `. ${p.note}`}{p.voidReason && `. ${p.voidReason}`}</span></span><StatusBadge status={PAYMENT_COLOR[p.status]} label={PAYMENT_STATUS[p.status] || p.status} /></li>)}
        {refunds.data.map((r) => <li key={r.id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex flex-wrap items-center gap-3"><span className="flex-1 min-w-[12rem]"><strong>Refund {money(r.amountUsd)}</strong><span className="block text-xs text-stone-700">{r.reason}{r.decisionNote && `. ${r.decisionNote}`}</span></span><StatusBadge status={PAYMENT_COLOR[r.status]} label={REFUND_STATUS[r.status]} /></li>)}
      </ul>
      {dialog && <AskModal key={dialog} {...dialogs[dialog]} onClose={() => setDialog(null)} />}
    </Section>
  );
}
