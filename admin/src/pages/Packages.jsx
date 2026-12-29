import { useState } from 'react';
import { Edit, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useData } from '../hooks/useData';
import { deleteRecord, updatePackage } from '../lib/api';
import { money } from '../lib/format';
import PackageModal from '../components/PackageModal';
import { Button, FilterTabs, IconButton, Panel, Results, SearchBox, useFeedback, usePaged } from '../components/ui';

export default function Packages() {
  const { isAdmin } = useAuth();
  const { packages, bookings } = useData();
  const { run, confirm, busy } = useFeedback();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null);
  const term = search.trim().toLowerCase();
  const isActive = (p) => p.isActive !== false;

  const shown = packages.data.filter((p) => (filter === 'all' || isActive(p) === (filter === 'active'))
    && [p.title, p.location, p.destination].some((v) => String(v || '').toLowerCase().includes(term)));
  const [page, pager] = usePaged(shown);

  const remove = (pkg) => {
    const open = bookings.data.filter((b) => b.packageId === pkg.id && ['pending', 'confirmed'].includes(b.status)).length;
    confirm({
      title: `Delete ${pkg.title}?`,
      message: `${open ? `${open} open booking${open === 1 ? ' uses' : 's use'} this package. ` : ''}It will be removed permanently. To take it off the website but keep it, hide it instead.`,
      button: 'Delete permanently',
      success: 'Package deleted.',
      action: () => deleteRecord('packages', pkg.id),
    });
  };

  return (
    <div className="space-y-6">
      <Panel className="p-4 flex flex-wrap items-center gap-3">
        <SearchBox label="Search title or destination" value={search} onChange={setSearch} />
        <FilterTabs label="Visibility" value={filter} onChange={setFilter} options={[['all', 'All'], ['active', 'Published'], ['hidden', 'Hidden']]} />
        <Button variant="primary" onClick={() => setEditing({})}><Plus className="w-4 h-4" aria-hidden="true" /> New package</Button>
      </Panel>
      <Results state={packages} count={shown.length} empty={packages.data.length ? 'No packages match.' : 'There are no packages in the database. The website is showing its built-in catalogue, and booking requests are refused until packages are added.'}>
        <Panel className="overflow-hidden">
          <div className="relative overflow-x-auto" tabIndex={0} role="group" aria-label="Packages table">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <thead className="bg-stone-50 text-xs text-stone-700 border-b border-stone-200"><tr>{['Package', 'Destination', 'Days', 'Price from', 'Rating', 'Visibility', 'Actions'].map((h) => <th key={h} scope="col" className="px-4 py-3.5">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-stone-200">
                {page.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3.5"><span className="flex items-center gap-3">{(p.heroImage || p.images?.[0]) && <img src={p.heroImage || p.images[0]} alt="" loading="lazy" className="w-12 h-12 rounded-xl object-cover" />}<span className="font-bold">{p.title}</span></span></td>
                    <td className="px-4 py-3.5">{p.location || p.destination}</td>
                    <td className="px-4 py-3.5">{p.durationDays}</td>
                    <td className="px-4 py-3.5 font-semibold">{money(Number(p.priceFrom) || 0)}</td>
                    <td className="px-4 py-3.5">{p.reviewCount ? `${p.rating} (${p.reviewCount})` : 'No reviews'}</td>
                    <td className="px-4 py-3.5"><Button disabled={busy} onClick={() => run(() => updatePackage(p.id, { isActive: !isActive(p) }), isActive(p) ? 'Package hidden from the website.' : 'Package published.')}><span>{isActive(p) ? 'Published: hide' : 'Hidden: publish'}<span className="sr-only"> {p.title}</span></span></Button></td>
                    <td className="px-4 py-3.5"><span className="flex">
                      <a href={`/package-detail.html?slug=${encodeURIComponent(p.slug || p.id.replace(/^package-/, ''))}`} target="_blank" rel="noopener noreferrer" aria-label={`View ${p.title} on the website`} className="p-2 rounded-lg text-stone-600 hover:bg-stone-100"><ExternalLink className="w-4 h-4" /></a>
                      <IconButton label={`Edit ${p.title}`} onClick={() => setEditing(p)}><Edit className="w-4 h-4" /></IconButton>
                      {isAdmin && <IconButton label={`Delete ${p.title}`} onClick={() => remove(p)}><Trash2 className="w-4 h-4" /></IconButton>}
                    </span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pager}
        </Panel>
      </Results>
      {editing && <PackageModal pkg={editing.id ? editing : null} onClose={() => setEditing(null)} />}
    </div>
  );
}
