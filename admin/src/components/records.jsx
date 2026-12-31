/** Shared pieces for every operating record: one form, one dialog, one table, one way to change status. */
import { useState } from 'react';
import { Link2, Plus, Trash2, X } from 'lucide-react';
import { deleteRecord, saveRecord } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { today } from '../lib/format';
import { ROLE_AREAS } from '../lib/options';
import ImagePicker from './ImagePicker';
import { Button, Field, IconButton, Modal, Panel, inputClass, useFeedback } from './ui';

export const options = (labels) => Object.entries(labels);
export const roleHolds = (person, area) => person.active && (person.admin || area === 'general' || (person.roles || []).some((r) => ROLE_AREAS[r]?.includes(area)));

export function useStaffNames() {
  const { staff } = useData();
  return (uid) => (uid ? staff.data.find((p) => p.id === uid)?.name || 'Former staff member' : 'Nobody yet');
}

const toForm = (fields, record) => Object.fromEntries(fields.map(({ name, type }) => {
  const value = record?.[name];
  if (type === 'checkbox') return [name, value === true];
  if (type === 'lines') return [name, (value || []).join('\n')];
  if (['checks', 'periods', 'items', 'images'].includes(type)) return [name, value || []];
  return [name, value ?? ''];
}));
const toValue = ({ type, of }, value) => {
  if (type === 'number') return value === '' ? null : Number(value);
  if (type === 'lines') return value.split('\n').map((line) => line.trim()).filter(Boolean);
  if (type === 'periods') return value.filter((p) => p.from || p.to);
  if (type === 'items') return value.map((item) => Object.fromEntries(of.map((f) => [f.name, toValue(f, item[f.name] ?? '')]))).filter((item) => Object.values(item).some((v) => v !== '' && v !== null));
  if (typeof value === 'string') return value.trim() === '' && type !== 'text' && type !== 'textarea' ? null : value;
  return value;
};

/**
 * Only what the person changed is sent, so two people editing different fields do not undo each other.
 * `send` replaces the normal way of saving, for example to keep a draft.
 */
export function useRecordForm(type, fields, record, defaults, send) {
  const start = toForm(fields, record || defaults);
  const [form, setForm] = useState(start);
  const [saved, setSaved] = useState(record ? start : {});
  const changes = () => Object.fromEntries(fields
    .filter(({ name }) => JSON.stringify(form[name]) !== JSON.stringify(saved[name]))
    .map((field) => [field.name, toValue(field, form[field.name])])
    .filter(([, value]) => record || (value !== null && value !== '')));
  const save = async (extra = {}) => {
    const data = { ...extra, ...changes() };
    const result = send ? await send(data) : await saveRecord(type, data, record?.id);
    setSaved(form);
    return result;
  };
  return { form, set: (name, value) => setForm((f) => ({ ...f, [name]: value })), save, changed: Object.keys(changes()).length > 0 };
}

export function StaffSelect({ area, value, onChange, ...props }) {
  const { staff } = useData();
  const people = staff.data.filter((p) => roleHolds(p, area) || p.id === value);
  return <select {...props} value={value} onChange={onChange}><option value="">Nobody yet</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>;
}

/** Rows of small records, such as itinerary days, extras or closed dates. */
function Rows({ label, rowName, addLabel, hint, of, value, onChange }) {
  const change = (index, name, next) => onChange(value.map((row, i) => (i === index ? { ...row, [name]: next } : row)));
  return (
    <fieldset className="sm:col-span-2 space-y-2 min-w-0">
      <legend className="text-xs font-bold text-stone-700 mb-1.5">{label}</legend>
      {hint && <p className="text-xs text-stone-600">{hint}</p>}
      {value.map((row, i) => (
        <div key={i} className="flex gap-2 items-start bg-stone-50 p-3 rounded-xl border border-stone-200">
          <div className="flex-1 grid sm:grid-cols-2 gap-2 min-w-0">
            {of.map(({ name, label: text, type = 'text', options: list, ...rest }) => {
              const props = { 'aria-label': `${rowName} ${i + 1}: ${text}`, placeholder: text, className: inputClass, value: row[name] ?? '', onChange: (e) => change(i, name, e.target.value), ...rest };
              if (type === 'select') return <select key={name} {...props}>{list.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select>;
              if (type === 'textarea') return <textarea key={name} rows="2" {...props} className={`${inputClass} sm:col-span-2`} />;
              return <input key={name} type={type} {...props} />;
            })}
          </div>
          <IconButton label={`Remove ${rowName.toLowerCase()} ${i + 1}`} onClick={() => onChange(value.filter((_, n) => n !== i))}><Trash2 className="w-4 h-4" /></IconButton>
        </div>
      ))}
      <Button onClick={() => onChange([...value, Object.fromEntries(of.map((f) => [f.name, f.initial ?? '']))])}><Plus className="w-4 h-4" aria-hidden="true" /> {addLabel}</Button>
    </fieldset>
  );
}
const PERIOD = [{ name: 'from', label: 'From', type: 'date', required: true }, { name: 'to', label: 'To', type: 'date', required: true }, { name: 'note', label: 'Reason', maxLength: 200 }];

function Images({ label, folder, value, onChange }) {
  return (
    <fieldset className="sm:col-span-2 space-y-2 min-w-0">
      <legend className="text-xs font-bold text-stone-700 mb-1.5">{label}</legend>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {value.map((url, i) => (
          <div key={url} className="relative rounded-xl overflow-hidden border border-stone-200 aspect-video bg-stone-100">
            <img src={url} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
            {i > 0 && <button type="button" className="absolute bottom-1 left-1 px-2 py-1 rounded-lg bg-stone-900 text-white text-[11px] font-bold" onClick={() => onChange([url, ...value.filter((u) => u !== url)])}>Make main</button>}
            <button type="button" aria-label={`Remove photo ${i + 1}`} className="absolute top-1 right-1 p-1.5 rounded-lg bg-stone-900 text-white" onClick={() => onChange(value.filter((u) => u !== url))}><X className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>
      <ImagePicker folder={folder} onAdd={(url) => onChange([...new Set([...value, url])])} />
    </fieldset>
  );
}

export function Fields({ fields, form, set, disabled }) {
  return (
    <fieldset disabled={disabled} className="grid sm:grid-cols-2 gap-4 min-w-0">
      {fields.map(({ name, label, type = 'text', hint, wide, options: list, area, blank, folder, ...rest }) => {
        const change = (e) => set(name, e.target.value);
        const span = wide || ['textarea', 'lines', 'image', 'checks'].includes(type) ? 'sm:col-span-2' : '';
        if (type === 'checkbox') {
          return <label key={name} className={`flex items-center gap-3 p-3 rounded-xl bg-stone-50 border border-stone-200 font-semibold ${span}`}><input type="checkbox" className="w-5 h-5 accent-safari-800" checked={form[name]} onChange={(e) => set(name, e.target.checked)} /><span>{label}{hint && <span className="block text-xs font-normal text-stone-600">{hint}</span>}</span></label>;
        }
        if (type === 'checks') {
          return (
            <fieldset key={name} className={span}>
              <legend className="text-xs font-bold text-stone-700 mb-1.5">{label}</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2">{list.map(([id, text]) => (
                <label key={id} className="flex items-center gap-2"><input type="checkbox" className="w-4 h-4 accent-safari-800" checked={form[name].includes(id)} onChange={(e) => set(name, e.target.checked ? [...form[name], id] : form[name].filter((v) => v !== id))} />{text}</label>
              ))}</div>
            </fieldset>
          );
        }
        if (type === 'periods') return <Rows key={name} label={label} hint={hint} rowName="Period" addLabel="Add dates" of={PERIOD} value={form[name]} onChange={(v) => set(name, v)} />;
        if (type === 'items') return <Rows key={name} label={label} hint={hint} {...rest} value={form[name]} onChange={(v) => set(name, v)} />;
        if (type === 'images') return <Images key={name} label={label} folder={folder} value={form[name]} onChange={(v) => set(name, v)} />;
        if (type === 'image') {
          return (
            <div key={name} className={span}>
              <p className="text-xs font-bold text-stone-700 mb-1.5">{label}</p>
              {form[name] && <div className="mb-2 flex items-end gap-3"><img src={form[name]} alt="Chosen" className="w-40 aspect-video object-cover rounded-xl border border-stone-200" /><Button onClick={() => set(name, '')}>Remove photo</Button></div>}
              <ImagePicker folder={folder} onAdd={(url) => set(name, url)} />
            </div>
          );
        }
        return (
          <Field key={name} label={label} hint={hint} className={span}>
            {(p) => {
              const props = { ...p, value: form[name], onChange: change, ...rest };
              if (type === 'staff') return <StaffSelect {...props} area={typeof area === 'function' ? area(form) : area} />;
              if (type === 'select') return <select {...props}>{(blank || !rest.required) && <option value="">{blank || 'Not set'}</option>}{rest.required && !form[name] && !blank && <option value="">Choose</option>}{list.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>;
              if (type === 'textarea' || type === 'lines') return <textarea rows="3" {...props} />;
              return <input {...props} type={type} />;
            }}
          </Field>
        );
      })}
    </fieldset>
  );
}

/**
 * Dialog for one record. `actions` adds buttons to the footer and receives { save, busy }.
 * `children` shows below the form.
 */
export function RecordModal({ type, title, subtitle, fields, record, defaults, send, saveLabel, onClose, onSaved, success = 'Saved.', size = 'max-w-2xl', readOnly, extra, remove, top, children, actions }) {
  const { run, confirm, busy } = useFeedback();
  const { isAdmin } = useAuth();
  const { form, set, save, changed } = useRecordForm(type, fields, record, defaults, send);
  const submit = async (e) => {
    e.preventDefault();
    let result;
    if (await run(async () => { result = await save(extra); }, success)) {
      if (onSaved) onSaved(result.id);
      else if (!record) onClose();
    }
  };
  const erase = () => confirm({
    title: `Delete ${remove.name}?`, message: remove.message || 'It will be removed permanently.', button: 'Delete permanently', success: 'Deleted.',
    action: async () => { await deleteRecord(remove.collection || type, record.id); onClose(); },
  });
  return (
    <Modal title={title} subtitle={subtitle} size={size} onClose={onClose} footer={(
      <>
        {remove && record && isAdmin && <Button className="mr-auto" disabled={busy} onClick={erase}>Delete</Button>}
        {actions?.({ changed, busy })}
        {!readOnly && <Button type="submit" form={`${type}-form`} variant="primary" disabled={busy || (record && !changed)}>{busy ? 'Saving...' : saveLabel || (record ? 'Save changes' : 'Save')}</Button>}
      </>
    )}>
      {top}
      <form id={`${type}-form`} onSubmit={submit}><Fields fields={fields} form={form} set={set} disabled={readOnly} /></form>
      {children}
    </Modal>
  );
}

/** Asks for the words a status change needs, such as a reason or an address. */
export function AskModal({ title, message, fields, button, variant = 'primary', onSubmit, onClose, success }) {
  const { run, busy } = useFeedback();
  const [form, setForm] = useState(() => toForm(fields, Object.fromEntries(fields.map((f) => [f.name, f.initial]))));
  const submit = async (e) => {
    e.preventDefault();
    const values = Object.fromEntries(fields.map((f) => [f.name, toValue(f, form[f.name])]));
    if (await run(() => onSubmit(values), success)) onClose();
  };
  return (
    <Modal title={title} onClose={onClose} footer={<><Button onClick={onClose}>Keep as it is</Button><Button type="submit" form="ask-form" variant={variant} disabled={busy}>{button}</Button></>}>
      {message && <p className="text-stone-700">{message}</p>}
      <form id="ask-form" onSubmit={submit}><Fields fields={fields.map(({ initial, ...f }) => f)} form={form} set={(name, value) => setForm((f) => ({ ...f, [name]: value }))} /></form>
    </Modal>
  );
}

/** Rows open with a real button, so the list works from the keyboard. */
export function RecordTable({ label, columns, rows, onOpen, footer }) {
  return (
    <Panel className="overflow-hidden">
      <div className="relative overflow-x-auto" tabIndex={0} role="group" aria-label={label}>
        <table className="w-full min-w-[48rem] text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-700"><tr>{columns.map(([head]) => <th key={head} scope="col" className="px-4 py-3 font-bold">{head}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone-200">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-stone-50 align-top">
                {columns.map(([head, cell], i) => (
                  <td key={head} className="px-4 py-3">
                    {i === 0 && onOpen ? <button type="button" className="font-bold text-safari-800 underline text-left" onClick={() => onOpen(row.id)}>{cell(row)}</button> : cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </Panel>
  );
}

export const Section = ({ title, action, children }) => (
  <section className="space-y-3 border-t border-stone-200 pt-5">
    <div className="flex items-center justify-between gap-3"><h3 className="font-bold text-stone-900">{title}</h3>{action}</div>
    {children}
  </section>
);

export function Due({ date, closed }) {
  if (!date) return <span className="text-stone-600">No date</span>;
  const late = !closed && date < today();
  return <span className={late ? 'font-bold text-rose-800' : ''}>{new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}{late && ' (late)'}</span>;
}

export const OpenLink = ({ href, children }) => <a href={href} className="inline-flex items-center gap-1 text-safari-800 underline"><Link2 className="w-3.5 h-3.5" aria-hidden="true" />{children}</a>;
export { inputClass };
