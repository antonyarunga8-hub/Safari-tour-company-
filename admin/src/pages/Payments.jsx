import { useState } from 'react';
import { PAYMENT_COLOR, movement } from '../components/BookingMoney';
import Report from '../components/Report';
import { AskModal, OpenLink, RecordTable, options, useStaffNames } from '../components/records';
import { Button, Field, FilterTabs, Panel, Results, SearchBox, StatusBadge, inputClass, usePaged, useFeedback } from '../components/ui';
import { useSetting, useSorted } from '../hooks/useData';
import { reconcilePayments, refundAction, voidPayment } from '../lib/api';
import { addDays, formatDay, money, today } from '../lib/format';
import { readStatement } from '../lib/money';
import { CURRENCIES, PAY_METHODS, PAYMENT_STATUS, REFUND_STATUS } from '../lib/options';

const amountOf = (r) => `${r.currency} ${r.amount.toLocaleString('en-US')}`;
const bookingLink = (r) => <OpenLink href={`#bookings/${r.bookingId}`}>{r.bookingReference || 'Booking'}</OpenLink>;

function Statement() {
  const { run, busy } = useFeedback();
  const [form, setForm] = useState({ method: 'bank', currency: 'USD', from: addDays(today(), -31), to: today(), text: '' });
  const [result, setResult] = useState(null);
  const field = (name) => ({ value: form[name], onChange: (e) => { setForm((f) => ({ ...f, [name]: e.target.value })); setResult(null); } });
  const compare = (e) => {
    e.preventDefault();
    const { text, ...rest } = form;
    run(async () => setResult(await reconcilePayments({ ...rest, rows: readStatement(text) })), 'Compared. Nothing was changed.');
  };
  const rows = result && [
    ...result.different.map(({ record, row }) => [record.reference, 'Different amount', amountOf(record), amountOf(row), record.bookingReference || '']),
    ...result.onlyStatement.map((r) => [r.reference, 'Not in our records', '', amountOf(r), '']),
    ...result.onlyRecords.map((r) => [r.reference, 'Not on the statement', amountOf(r), '', r.bookingReference || '']),
  ];
  return (
    <>
      <Panel className="p-5 space-y-4">
        <h2 className="font-bold">Check against a statement</h2>
        <form className="space-y-4" onSubmit={compare}>
          <div className="grid sm:grid-cols-4 gap-3">
            <Field label="Method">{(p) => <select {...p} {...field('method')}>{options(PAY_METHODS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>}</Field>
            <Field label="Currency">{(p) => <select {...p} {...field('currency')}>{options(CURRENCIES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>}</Field>
            <Field label="From">{(p) => <input {...p} type="date" required {...field('from')} />}</Field>
            <Field label="To">{(p) => <input {...p} type="date" required {...field('to')} />}</Field>
          </div>
          <Field label="Lines from the statement" hint="One per line: reference, then a comma or tab, then the amount. Money you sent has a minus. Copy only customer payments; the lines are not saved.">{(p) => <textarea {...p} rows="6" required className={`${inputClass} font-mono`} {...field('text')} />}</Field>
          <Button type="submit" variant="primary" disabled={busy}>Compare</Button>
        </form>
      </Panel>
      {result && <Report title="Differences" note={`${result.matched.length} lines agree.`} head={['Reference', 'Problem', 'Our record', 'Statement', 'Booking']} rows={rows} empty="No differences." />}
    </>
  );
}

function Records({ payments, refunds }) {
  const nameOf = useStaffNames();
  const [view, setView] = useState('refunds');
  const [search, setSearch] = useState('');
  const [asking, setAsking] = useState(null);
  const matches = (r) => `${r.reference || ''} ${r.bookingReference || ''}`.toLowerCase().includes(search.trim().toLowerCase());
  const waiting = refunds.data.filter((r) => ['requested', 'approved'].includes(r.status));
  const shown = (view === 'refunds' ? waiting : view === 'decided' ? refunds.data.filter((r) => !waiting.includes(r)) : payments.data).filter(matches);
  const [rows, pager] = usePaged(shown);
  const note = (label, required) => ({ name: 'note', label, type: 'textarea', maxLength: 500, required });
  const dialogs = {
    approve: { title: 'Approve the refund', button: 'Approve', variant: 'success', success: 'Approved. Now send the money, then record it here.', message: 'This sends no money.', fields: [note('Note', false)] },
    decline: { title: 'Decline the refund', button: 'Decline', variant: 'danger', success: 'Declined.', fields: [note('Reason', true)] },
    withdraw: { title: 'Withdraw the approval', button: 'Withdraw', variant: 'danger', success: 'Withdrawn.', fields: [note('Reason', true)] },
    paid: { title: 'Record that the refund was sent', button: 'Save record', success: 'Recorded as sent.', message: 'Send the money with your bank or M-Pesa first. This only writes it down.', fields: [...movement('sent'), { name: 'paidOn', label: 'Date sent', type: 'date', required: true, max: today(), initial: today() }] },
    void: { title: 'Correct a wrong entry', button: 'Correct entry', variant: 'danger', success: 'The entry no longer counts.', message: 'It stays visible with your reason. Then record the right one on the booking.', fields: [{ name: 'reason', label: 'What was wrong?', required: true, maxLength: 300, wide: true }] },
  };
  const words = { approve: 'Approve', decline: 'Decline', withdraw: 'Withdraw', paid: 'Record as sent', void: 'Correct' };
  const act = (name, r) => <Button key={name} aria-label={`${words[name]}: ${r.bookingReference || r.reference}`} onClick={() => setAsking([name, r])}>{words[name]}</Button>;
  const refundColumns = [
    ['Booking', bookingLink], ['Refund', (r) => money(r.amountUsd)], ['Reason', (r) => <>{r.reason}{r.decisionNote && <span className="block text-xs text-stone-700">{r.decisionNote}</span>}</>], ['Asked by', (r) => nameOf(r.requestedBy)],
    ['Status', (r) => <StatusBadge status={PAYMENT_COLOR[r.status]} label={REFUND_STATUS[r.status]} />],
    ['Action', (r) => <span className="flex flex-wrap gap-2">{{ requested: ['approve', 'decline'], approved: ['paid', 'withdraw'] }[r.status]?.map((name) => act(name, r))}{r.status === 'paid' && `${amountOf(r)}, ${r.reference}`}</span>],
  ];
  const paymentColumns = [
    ['Booking', bookingLink], ['Received', (p) => <>{amountOf(p)}{p.currency !== 'USD' && <span className="block text-xs text-stone-700">{money(p.amountUsd)}</span>}</>], ['Date', (p) => formatDay(p.receivedOn)], ['Method', (p) => PAY_METHODS[p.method]], ['Reference', (p) => <span className="break-all">{p.reference}</span>],
    ['Status', (p) => <><StatusBadge status={PAYMENT_COLOR[p.status]} label={PAYMENT_STATUS[p.status] || p.status} />{p.voidReason && <span className="block text-xs text-stone-700 mt-1">{p.voidReason}</span>}</>], ['Recorded by', (p) => nameOf(p.recordedBy)],
    ['Action', (p) => p.status === 'recorded' && act('void', p)],
  ];
  const [name, record] = asking || [];
  return (
    <>
      <Panel className="p-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs label="Show" value={view} onChange={setView} options={[['refunds', 'Refunds to handle', waiting.length], ['decided', 'Finished refunds', refunds.data.length - waiting.length], ['payments', 'Money received', payments.data.length]]} />
        <SearchBox label="Search records" value={search} onChange={setSearch} />
      </Panel>
      <Results state={payments.error ? payments : refunds} count={shown.length} empty="Nothing here.">
        <RecordTable label={view === 'payments' ? 'Payments' : 'Refunds'} rows={rows} footer={pager} columns={view === 'payments' ? paymentColumns : refundColumns} />
      </Results>
      {asking && <AskModal {...dialogs[name]} onClose={() => setAsking(null)} onSubmit={(v) => (name === 'void' ? voidPayment({ ...v, id: record.id }) : refundAction({ ...v, action: name, id: record.id }))} />}
    </>
  );
}

export default function Payments() {
  const finance = useSetting('finance');
  const payments = useSorted('payments');
  const refunds = useSorted('refunds');
  if (!finance) return <p>Loading...</p>;
  return (
    <div className="space-y-6">
      <Panel className="p-4"><p className="text-sm text-stone-700">{finance.records ? 'These are notes of money that moved outside this system. ' : 'Payment records are switched off. An administrator can switch them on under Settings. '}The website takes no payments and sends no refunds.</p></Panel>
      {(finance.records || payments.data.length > 0) && <Records payments={payments} refunds={refunds} />}
      {finance.records && <Statement />}
    </div>
  );
}
