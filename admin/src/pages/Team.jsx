import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Fields, options } from '../components/records';
import { Button, Modal, Panel, Results, StatusBadge, useFeedback } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { setStaffAccess } from '../lib/api';
import { today } from '../lib/format';
import { FUNCTIONS, ROLES } from '../lib/options';

function AccessModal({ person, onClose }) {
  const { run, busy } = useFeedback();
  const [form, setForm] = useState({ functions: person?.functions || [], email: person?.email || '', name: person?.name || '', title: person?.title || '', responsibilities: person?.responsibilities || '', roles: person?.roles || [], admin: person?.admin || false, active: person ? person.active : true });
  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => setStaffAccess(form), 'Access saved. It applies when they next sign in, or within an hour.')) onClose();
  };
  return (
    <Modal title={person ? person.name : 'Add a team member'} subtitle="They need an account on the website with a verified email address." size="max-w-2xl" onClose={onClose}
      footer={<><Button onClick={onClose}>Discard</Button><Button type="submit" form="access-form" variant="primary" disabled={busy}>Save access</Button></>}>
      <form id="access-form" onSubmit={submit}>
        <Fields form={form} set={(name, value) => setForm((f) => ({ ...f, [name]: value }))} fields={[
          { name: 'email', label: 'Email address', type: 'email', required: true, readOnly: Boolean(person) },
          { name: 'name', label: 'Name', maxLength: 100 },
          { name: 'title', label: 'Job title', maxLength: 100, wide: true },
          { name: 'roles', label: 'Roles', type: 'checks', options: options(ROLES).map(([id, [name]]) => [id, name]) },
          { name: 'functions', label: 'Marketing functions', type: 'checks', options: options(FUNCTIONS).map(([id, [name]]) => [id, name]) },
          { name: 'admin', label: 'Administrator', type: 'checkbox', wide: true, hint: 'Can see and change everything, delete records and manage access.' },
          { name: 'responsibilities', label: 'Responsibilities', type: 'textarea', maxLength: 2000 },
          { name: 'active', label: 'Has access', type: 'checkbox', wide: true, hint: 'Untick to remove all access but keep their name on past work.' },
        ]} />
      </form>
    </Modal>
  );
}

export default function Team() {
  const { staff, tasks } = useData();
  const { isAdmin } = useAuth();
  const [editing, setEditing] = useState(null);
  const open = (p) => tasks.data.filter((t) => t.assigneeUid === p.id && ['open', 'in_progress'].includes(t.status));
  const current = staff.data.find((p) => p.id === editing);
  return (
    <div className="space-y-6">
      {isAdmin && <div className="flex justify-end"><Button variant="primary" onClick={() => setEditing('new')}><Plus className="w-4 h-4" aria-hidden="true" /> Add a team member</Button></div>}
      <Results state={staff} count={staff.data.length} empty="Nobody is listed yet. Add yourself and your team so that work can be assigned.">
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {staff.data.map((p) => {
            const work = open(p);
            const late = work.filter((t) => t.dueDate && t.dueDate < today()).length;
            return (
              <Panel key={p.id} className="p-5 space-y-3">
                <div className="flex justify-between gap-2"><div className="min-w-0"><h2 className="font-bold">{p.name}</h2><p className="text-xs text-stone-600 break-words">{p.title || 'No job title'} · {p.email}</p></div>{!p.active && <StatusBadge status="off" label="No access" />}</div>
                <p className="text-sm font-semibold">{p.admin ? 'Administrator' : (p.roles || []).map((r) => ROLES[r]?.[0]).join(', ') || 'No role'}</p>
                {p.functions?.length > 0 && <p className="text-xs text-stone-700">{p.functions.map((f) => FUNCTIONS[f]?.[0]).join(', ')}</p>}
                {p.responsibilities && <p className="text-sm whitespace-pre-line">{p.responsibilities}</p>}
                <p className="text-xs text-stone-700">{work.length} open task{work.length === 1 ? '' : 's'}{late > 0 && <strong className="text-rose-800">, {late} late</strong>}{!isAdmin && ' that you can see'}</p>
                {isAdmin && <Button onClick={() => setEditing(p.id)}>Change access</Button>}
              </Panel>
            );
          })}
        </div>
      </Results>
      <Panel className="p-5">
        <h2 className="font-bold mb-3">What each role does</h2>
        <dl className="grid md:grid-cols-2 gap-4 text-sm">{options(ROLES).map(([id, [name, text]]) => <div key={id}><dt className="font-semibold">{name}</dt><dd className="text-stone-700">{text}</dd></div>)}</dl>
      </Panel>
      {(editing === 'new' || current) && <AccessModal key={editing} person={current} onClose={() => setEditing(null)} />}
    </div>
  );
}
