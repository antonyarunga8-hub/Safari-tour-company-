import { useEffect, useMemo, useState } from 'react';
import { collection } from 'firebase/firestore';
import { Plus } from 'lucide-react';
import { db } from '../firebase';
import { AskModal, Due, OpenLink, RecordModal, options, roleHolds, useStaffNames } from '../components/records';
import { Button, Field, FilterTabs, Modal, Panel, Results, SearchBox, StatusBadge, inputClass, useFeedback } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useData, useLive, useSorted } from '../hooks/useData';
import { careMessage, importStarter, integrationStatus, saveRecord } from '../lib/api';
import { formatDateTime, millis, phoneDigits } from '../lib/format';
import { CARE_STATUS, TEMPLATE_CATEGORIES, TEMPLATE_CHANNELS } from '../lib/options';

const DELIVERY = { sending: 'Being sent', retry: 'Will be tried again', unknown: 'Not clear: look in WhatsApp', note: 'Staff note, not sent', recorded: 'Recorded by staff', received: 'Received', accepted: 'Accepted by WhatsApp', sent: 'Sent', delivered: 'Delivered', read: 'Read', failed: 'Not delivered' };

function Composer({ customer, conversation, templates, canSend }) {
  const { run, busy } = useFeedback();
  const [body, setText] = useState('');
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  // Other words are another message. Only the very same one counts as a repeat.
  const setBody = (text) => { setText(text); setRequestId(crypto.randomUUID()); };
  const [chosen, setChosen] = useState(null);
  const windowOpen = conversation && millis(conversation.lastInboundAt) > Date.now() - 24 * 3600000;
  const submit = (mode, direction, success) => run(async () => { await careMessage({ customerId: customer.id, ...(conversation ? { conversationId: conversation.id } : {}), mode, direction, body, ...(mode === 'send' ? { requestId } : {}) }).then((answer) => { setBody(''); told(answer); }); }, success);
  const told = (answer) => { if (answer.notice) throw Object.assign(new Error(answer.notice), { code: 'failed-precondition' }); };
  const usable = templates.filter((t) => t.isActive && t.approved && t.channel === 'whatsapp');
  // A template still holding {date} or {amount} is not ready to go to a customer.
  const unfinished = body.match(/\{[^}]+\}/g);
  return (
    <div className="p-4 border-t border-stone-200 space-y-3">
      <Field label="Start from a template">
        {(p) => <select {...p} value="" onChange={(e) => setBody(usable.find((t) => t.id === e.target.value).body.replaceAll('{name}', customer.name.split(' ')[0]))}><option value="">Choose a template</option>{usable.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
      </Field>
      {canSend && <Button onClick={() => setChosen('')}>Send a template approved by Meta</Button>}
      {chosen !== null && <MetaTemplate customer={customer} conversation={conversation} templates={usable.filter((t) => t.metaApproved)} onClose={() => setChosen(null)} />}
      <Field label="Message">{(p) => <textarea {...p} rows="4" maxLength="4096" value={body} onChange={(e) => setBody(e.target.value)} />}</Field>
      {unfinished && <p className="text-xs font-bold text-amber-900">Fill in {[...new Set(unfinished)].join(', ')} first.</p>}
      <div className="flex flex-wrap gap-2">
        {canSend && <Button variant="primary" disabled={busy || !body.trim() || unfinished || !windowOpen} onClick={() => submit('send', 'out', 'WhatsApp accepted the message.')}>Send now</Button>}
        {body.trim() && !unfinished
          ? <a className="inline-flex items-center px-4 py-2.5 rounded-xl text-xs font-bold bg-white hover:bg-stone-100 text-stone-800 border border-stone-300" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${conversation?.phoneDigits || phoneDigits(customer.phone)}?text=${encodeURIComponent(body)}`}>Open in WhatsApp</a>
          : <Button disabled>Open in WhatsApp</Button>}
        <Button disabled={busy || !body.trim() || unfinished} onClick={() => submit('record', 'out', 'Recorded as sent by you.')}>I sent this</Button>
        <Button disabled={busy || !body.trim()} onClick={() => submit('record', 'in', 'Customer message recorded.')}>The customer wrote this</Button>
        {conversation && <Button disabled={busy || !body.trim()} onClick={() => submit('note', undefined, 'Note saved for your team.')}>Save as staff note</Button>}
      </div>
      <p className="text-xs text-stone-600">
        {canSend
          ? windowOpen ? 'Free replies are open until 24 hours after the customer\'s last message.' : 'WhatsApp allows free replies only within 24 hours of the customer\'s last message. Send an approved template, or use the WhatsApp app.'
          : 'Sending from here is not connected. Open WhatsApp, send the message there, then press "I sent this" to keep the record.'}
      </p>
    </div>
  );
}

/** Outside the 24 hours Meta accepts only its approved templates, word for word, with the values filled in. */
function MetaTemplate({ customer, conversation, templates, onClose }) {
  const { run, busy } = useFeedback();
  const [id, setId] = useState('');
  const [values, setFilled] = useState({});
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const setValues = (filled) => { setFilled(filled); setRequestId(crypto.randomUUID()); };
  const template = templates.find((t) => t.id === id);
  const words = template ? [...new Set((template.body.match(/\{[^{}]+\}/g) || []).map((w) => w.slice(1, -1)))] : [];
  const given = { name: customer.name.split(' ')[0], ...values };
  const send = async (e) => {
    e.preventDefault();
    if (await run(() => careMessage({ customerId: customer.id, ...(conversation ? { conversationId: conversation.id } : {}), mode: 'template', templateId: id, values: Object.fromEntries(words.map((w) => [w, given[w] || ''])), requestId })
      .then((answer) => { if (answer.notice) throw Object.assign(new Error(answer.notice), { code: 'failed-precondition' }); }), 'WhatsApp accepted the message.')) onClose();
  };
  return (
    <Modal title="Send an approved template" onClose={onClose} footer={<><Button onClick={onClose}>Close</Button><Button type="submit" form="meta-template" variant="primary" disabled={busy || !template || words.some((w) => !given[w]?.trim())}>Send now</Button></>}>
      {templates.length === 0 ? <p>No template is approved by Meta yet. A manager adds this on the Templates tab.</p> : (
        <form id="meta-template" onSubmit={send} className="space-y-4">
          <Field label="Template">{(p) => <select {...p} value={id} onChange={(e) => { setId(e.target.value); setValues({}); }}><option value="">Choose a template</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}</Field>
          {words.map((w) => <Field key={w} label={w}>{(p) => <input {...p} required maxLength="300" value={given[w] || ''} onChange={(e) => setValues({ ...values, [w]: e.target.value })} />}</Field>)}
          {template && <p className="p-3 rounded-xl bg-stone-50 border border-stone-200 whitespace-pre-line">{template.body.replace(/\{([^{}]+)\}/g, (all, w) => given[w] || all)}</p>}
        </form>
      )}
    </Modal>
  );
}

function Thread({ conversation, canSend }) {
  const { run, busy } = useFeedback();
  const nameOf = useStaffNames();
  const source = useMemo(() => collection(db, 'conversations', conversation.id, 'messages'), [conversation.id]);
  const live = useLive(source);
  const messages = [...live.data].sort((a, b) => millis(a.sentAt) - millis(b.sentAt));
  return (
    <div className="p-4 space-y-3 max-h-[28rem] overflow-y-auto" tabIndex={0} role="group" aria-label="Messages">
      <Results state={live} count={messages.length} empty="No messages yet.">
        <ol className="space-y-3">
          {messages.map((m) => (
            <li key={m.id} className={`max-w-[85%] p-3 rounded-2xl text-sm ${m.direction === 'out' ? 'ml-auto bg-safari-800 text-white' : m.direction === 'internal' ? 'mx-auto bg-amber-50 border border-amber-300 text-stone-900' : 'bg-stone-100 text-stone-900'}`}>
              <p className="whitespace-pre-line break-words">{m.body}</p>
              <p className={`text-[11px] mt-1 ${m.direction === 'out' ? 'text-stone-100' : 'text-stone-700'}`}>{formatDateTime(m.sentAt)} · {DELIVERY[m.delivery] || m.delivery}{m.by && ` · ${nameOf(m.by)}`}</p>
              {m.failure && <p className="text-[11px] mt-1 font-bold">{m.failure}</p>}
              {canSend && !m.waMessageId && ['failed', 'retry', 'unknown'].includes(m.delivery) && <Button className="mt-2" disabled={busy} onClick={() => run(() => careMessage({ customerId: conversation.customerId, conversationId: conversation.id, mode: 'again', messageId: m.id }), 'Tried again. See the result under the message.')}>Try again</Button>}
            </li>
          ))}
        </ol>
      </Results>
    </div>
  );
}

const TEMPLATE_FIELDS = [
  { name: 'name', label: 'Name', required: true, maxLength: 100, wide: true },
  { name: 'channel', label: 'Channel', type: 'select', required: true, options: options(TEMPLATE_CHANNELS) },
  { name: 'category', label: 'Used for', type: 'select', required: true, options: options(TEMPLATE_CATEGORIES) },
  { name: 'body', label: 'Message', type: 'textarea', rows: 7, required: true, maxLength: 2000, hint: '{name} is filled in for you. Other words in brackets, such as {date}, must be replaced before sending.' },
  { name: 'metaName', label: 'Name at Meta', maxLength: 120, hint: 'Only for sending from the portal. Small letters, digits and _.' },
  { name: 'metaLanguage', label: 'Language at Meta', maxLength: 10, hint: 'For example en or en_US.' },
  { name: 'isActive', label: 'In use', type: 'checkbox', wide: true },
];
function Templates({ templates }) {
  const { run, busy } = useFeedback();
  const { can } = useAuth();
  const [editing, setEditing] = useState(null);
  const current = templates.data.find((t) => t.id === editing);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 justify-end">
        <Button disabled={busy} onClick={() => run(() => importStarter({ kind: 'templates' }), 'Starter templates are in place. A manager has to approve each one before it can be used.')}>Add starter templates</Button>
        <Button variant="primary" onClick={() => setEditing('new')}><Plus className="w-4 h-4" aria-hidden="true" /> New template</Button>
      </div>
      <Results state={templates} count={templates.data.length} empty="No templates yet.">
        <div className="grid md:grid-cols-2 gap-4">
          {templates.data.map((t) => (
            <Panel key={t.id} className="p-4 space-y-2">
              <div className="flex justify-between gap-2"><button type="button" className="font-bold text-safari-800 underline text-left" onClick={() => setEditing(t.id)}>{t.name}</button><span className="flex gap-1">{!t.isActive && <StatusBadge status="off" label="Not in use" />}<StatusBadge status={t.approved ? 'approved' : 'pending'} label={t.approved ? 'Approved' : 'Not approved'} />{t.metaApproved && <StatusBadge status="approved" label="Approved by Meta" />}</span></div>
              <p className="text-xs text-stone-600">{TEMPLATE_CHANNELS[t.channel]} · {TEMPLATE_CATEGORIES[t.category]}</p>
              <p className="text-sm whitespace-pre-line">{t.body}</p>
              {can('manager') && <Button disabled={busy} aria-label={`${t.approved ? 'Withdraw approval' : 'Approve'}: ${t.name}`} onClick={() => run(() => saveRecord('messageTemplates', { approved: !t.approved }, t.id), t.approved ? 'Approval withdrawn.' : 'Template approved. The team can use it now.')}>{t.approved ? 'Withdraw approval' : 'Approve'}</Button>}
              {can('manager') && t.channel === 'whatsapp' && t.metaName && t.metaLanguage && <Button className="ml-2" disabled={busy} aria-label={`${t.metaApproved ? 'Not approved by Meta any more' : 'Meta approved these words'}: ${t.name}`} onClick={() => run(() => saveRecord('messageTemplates', { metaApproved: !t.metaApproved }, t.id), t.metaApproved ? 'Saved. It cannot be sent from here now.' : 'Saved. It can be sent from here once WhatsApp is connected.')}>{t.metaApproved ? 'Not approved by Meta any more' : 'Meta approved these words'}</Button>}
            </Panel>
          ))}
        </div>
      </Results>
      {(editing === 'new' || current) && <RecordModal key={editing} type="messageTemplates" title={current ? 'Reply template' : 'New template'} record={current} defaults={{ channel: 'whatsapp', isActive: true }} fields={TEMPLATE_FIELDS} onClose={() => setEditing(null)} remove={{ name: 'this template' }} />}
    </div>
  );
}

export default function Care({ openId, onOpen }) {
  const { conversations } = useData();
  const customers = useSorted('customers');
  const templates = useSorted('messageTemplates');
  const nameOf = useStaffNames();
  const { run, busy } = useFeedback();
  const [chosen, setView] = useState('waiting_staff');
  // An open conversation always wins over the templates list.
  const view = chosen === 'templates' && openId ? 'all' : chosen;
  const [search, setSearch] = useState('');
  const { user } = useAuth();
  const [status, setStatus] = useState(null);
  useEffect(() => { integrationStatus().then(setStatus, console.error); }, []);

  const starting = openId?.startsWith('new');
  const newCustomer = starting && customers.data.find((c) => c.id === openId.split(':')[1]);
  // A customer with an existing thread goes straight to it.
  const current = conversations.data.find((c) => c.id === (newCustomer ? `wa_${phoneDigits(newCustomer.phone)}` : openId));
  // Two people can share a phone. The conversation belongs to the one it was started with.
  const customer = current ? customers.data.find((c) => c.id === current.customerId) : newCustomer;
  const shared = current && newCustomer && customer && customer.id !== newCustomer.id;
  const VIEWS = { all: () => true, mine: (c) => c.assigneeUid === user.uid && c.status !== 'resolved', escalated: (c) => c.escalated && c.status !== 'resolved' };
  const inView = (v) => conversations.data.filter(VIEWS[v] || ((c) => c.status === v));
  const shown = (VIEWS[view] || CARE_STATUS[view] ? inView(view) : []).filter((c) => `${c.customerName} ${c.subject || ''} ${c.lastMessage || ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  const count = (s) => inView(s).length;

  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs label="Show" value={view} onChange={(next) => { setView(next); if (next === 'templates') onOpen(null); }} options={[...options(CARE_STATUS).map(([id, text]) => [id, text, count(id)]), ['mine', 'Mine', count('mine')], ['escalated', 'With a manager', count('escalated')], ['all', 'All', conversations.data.length], ['templates', 'Templates', templates.data.length]]} />
        {view !== 'templates' && <SearchBox label="Search conversations" value={search} onChange={setSearch} />}
        <Button variant="primary" onClick={() => onOpen('new')}><Plus className="w-4 h-4" aria-hidden="true" /> New conversation</Button>
      </Panel>
      {view === 'templates' ? <Templates templates={templates} /> : (
        <div className="grid lg:grid-cols-[20rem_1fr] gap-6 items-start">
          <Results state={conversations} count={shown.length} empty="No conversations here.">
            <Panel className="overflow-hidden"><ul className="divide-y divide-stone-200">
              {shown.slice(0, 100).map((c) => (
                <li key={c.id}><button type="button" aria-current={current?.id === c.id || undefined} className={`w-full text-left p-4 ${current?.id === c.id ? 'bg-stone-100' : 'hover:bg-stone-50'}`} onClick={() => onOpen(c.id)}>
                  <span className="flex justify-between gap-2"><span className="font-bold text-sm truncate">{c.customerName}</span><StatusBadge status={c.status} label={CARE_STATUS[c.status]} /></span>
                  {(c.escalated || c.priority === 'urgent') && <span className="flex gap-1 mt-1">{c.escalated && <StatusBadge status="lost" label="With a manager" />}{c.priority === 'urgent' && <StatusBadge status="high" label="Urgent" />}</span>}
                  <span className="block text-xs text-stone-600 truncate mt-1">{c.lastMessage}</span>
                  <span className="block text-xs text-stone-600 mt-1">{nameOf(c.assigneeUid)}{c.followUpDate && <> · Follow up <Due date={c.followUpDate} /></>}</span>
                </button></li>
              ))}
            </ul></Panel>
          </Results>
          {starting && !newCustomer && (
            <Panel className="p-5"><Field label="Customer" hint="Only customers with a phone number are listed. Add new people on the Customers page.">{(p) => (
              <select {...p} value="" onChange={(e) => onOpen(`new:${e.target.value}`)}><option value="">{customers.loading ? 'Loading...' : 'Choose a customer'}</option>{customers.data.filter((c) => c.phone).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>)}</select>
            )}</Field></Panel>
          )}
          {customer && (
            <Panel className="overflow-hidden min-w-0">
              <div className="p-4 border-b border-stone-200 space-y-3">
                <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold">{customer.name} <span className="font-normal text-stone-600">{customer.phone}</span></h2><OpenLink href={`#customers/${customer.id}`}>Customer profile</OpenLink></div>
                {shared && <p className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-sm">{newCustomer.name} uses the same phone number as {customer.name}, so their messages are kept here. If they are one person, ask a manager to merge the profiles.</p>}
                {current && <Handling key={`${current.id}${millis(current.updatedAt)}`} conversation={current} run={run} busy={busy} />}
              </div>
              {current && <Thread conversation={current} canSend={status?.whatsappSend} />}
              <Composer key={customer.id} customer={customer} conversation={current} templates={templates.data} canSend={status?.whatsappSend} />
            </Panel>
          )}
          {!customer && !starting && <Panel className="p-12 text-center text-stone-600">Choose a conversation, or start one.</Panel>}
        </div>
      )}
    </div>
  );
}

function Handling({ conversation, run, busy }) {
  const { staff } = useData();
  const save = (changes) => run(() => saveRecord('conversations', changes, conversation.id), 'Conversation updated.');
  const people = staff.data.filter((p) => p.id === conversation.assigneeUid || roleHolds(p, 'sales'));
  const [asking, setAsking] = useState(false);
  return (
    <div className="space-y-3">
    {conversation.escalated && <p className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-sm"><strong>With a manager:</strong> {conversation.escalationNote}</p>}
    <div className="grid sm:grid-cols-4 gap-3 text-xs">
      <label className="font-bold">Assigned to<select className={`${inputClass} mt-1`} disabled={busy} value={conversation.assigneeUid || ''} onChange={(e) => save({ assigneeUid: e.target.value || null })}><option value="">Nobody yet</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="font-bold">Status<select className={`${inputClass} mt-1`} disabled={busy} value={conversation.status} onChange={(e) => save({ status: e.target.value })}>{options(CARE_STATUS).map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></label>
      <label className="font-bold">Follow up on<input type="date" className={`${inputClass} mt-1`} disabled={busy} defaultValue={conversation.followUpDate || ''} onBlur={(e) => { if (e.target.value !== (conversation.followUpDate || '')) save({ followUpDate: e.target.value || null }); }} /></label>
      <label className="font-bold">Priority<select className={`${inputClass} mt-1`} disabled={busy} value={conversation.priority || 'normal'} onChange={(e) => save({ priority: e.target.value })}><option value="normal">Normal</option><option value="urgent">Urgent</option></select></label>
    </div>
    {conversation.escalated ? <Button disabled={busy} onClick={() => save({ escalated: false })}>Manager is done</Button> : <Button disabled={busy} onClick={() => setAsking(true)}>Ask a manager</Button>}
    {asking && <AskModal title="Ask a manager" button="Ask" success="Managers were notified in the portal." onClose={() => setAsking(false)} fields={[{ name: 'escalationNote', label: 'What do they need to decide?', type: 'textarea', required: true, maxLength: 1000 }]} onSubmit={(v) => saveRecord('conversations', { ...v, escalated: true }, conversation.id)} />}
    </div>
  );
}
