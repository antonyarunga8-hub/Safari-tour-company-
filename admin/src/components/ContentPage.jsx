/** List and editor shared by every kind of website content. */
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { ContentEditor, ContentStatus, isLive } from './Publishing';
import { RecordTable } from './records';
import { Button, FilterTabs, Panel, Results, SearchBox, usePaged } from './ui';

export default function ContentPage({ type, state, openId, onOpen, name, text, columns, fields, defaults, searchText, empty, newLabel, preview, remove, tools, note, prepare, children }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const live = (r) => isLive(type, r);
  const shown = state.data.filter((r) => (filter === 'all' || live(r) === (filter === 'live')) && searchText(r).toLowerCase().includes(search.trim().toLowerCase()));
  const [page, pager] = usePaged(shown);
  const current = state.data.find((r) => r.id === openId);
  const count = state.data.filter(live).length;
  return (
    <div className="space-y-6">
      <Panel className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <SearchBox label={`Search ${name}`} value={search} onChange={setSearch} />
          <FilterTabs label="Visibility" value={filter} onChange={setFilter} options={[['all', 'All', state.data.length], ['live', 'Published', count], ['hidden', 'Not public', state.data.length - count]]} />
          {tools}
          <Button variant="primary" onClick={() => onOpen('new')}><Plus className="w-4 h-4" aria-hidden="true" /> {newLabel}</Button>
        </div>
        {note && <p className="text-sm text-stone-700">{note}</p>}
      </Panel>
      <Results state={state} count={shown.length} empty={state.data.length ? 'Nothing matches.' : empty}>
        <RecordTable label={name[0].toUpperCase() + name.slice(1)} rows={page} onOpen={onOpen} footer={pager} columns={[...columns, ['Status', (r) => <ContentStatus type={type} record={r} />]]} />
      </Results>
      {(openId === 'new' || current) && (
        <ContentEditor key={openId} type={type} title={current ? text(current) : newLabel} record={current} fields={fields} defaults={defaults} prepare={prepare}
          onClose={() => onOpen(null)} onSaved={onOpen} preview={current && preview?.(current)}
          remove={{ name: current && text(current), message: remove?.(current) || 'It disappears from the website. An administrator can bring it back from the Publishing page.' }}>{children}</ContentEditor>
      )}
    </div>
  );
}
