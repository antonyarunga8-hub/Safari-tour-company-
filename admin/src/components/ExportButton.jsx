import { useState } from 'react';
import { Download } from 'lucide-react';
import { exportRecords } from '../lib/api';
import { downloadCsv } from '../lib/format';
import { AskModal } from './records';
import { Button } from './ui';

/** Lists with personal details leave the portal only with a reason, which the activity log keeps. */
export default function ExportButton({ kind, name, headers, ids, label = 'Export these' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button disabled={ids?.length === 0} onClick={() => setOpen(true)}><Download className="w-4 h-4" aria-hidden="true" /> {label}</Button>
      {open && <AskModal title={`Export ${ids ? `${ids.length} ` : ''}${name}`} button="Download" success="File downloaded. The export was recorded in the activity log." onClose={() => setOpen(false)}
        message="The file holds personal details. Keep it safe and delete it when you no longer need it."
        fields={[{ name: 'reason', label: 'Why do you need it?', required: true, wide: true, maxLength: 300 }]}
        onSubmit={async (v) => downloadCsv(name.replace(/ /g, '-'), headers, (await exportRecords({ kind, reason: v.reason, ...(ids ? { ids } : {}) })).rows)} />}
    </>
  );
}
