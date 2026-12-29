import ContentPage from '../components/ContentPage';
import { SEO_FIELDS } from '../components/Publishing';
import { useData } from '../hooks/useData';
import { money } from '../lib/format';

const FIELDS = [
  { name: 'title', label: 'Title', required: true, maxLength: 200, wide: true },
  { name: 'location', label: 'Destination', required: true, maxLength: 200 },
  { name: 'priceFrom', label: 'Price per person from (USD)', type: 'number', required: true, min: 1, step: '0.01', hint: 'New booking requests use this price.' },
  { name: 'durationDays', label: 'Duration (days)', type: 'number', required: true, min: 1, max: 60, step: 1 },
  { name: 'maxGuests', label: 'Largest group', type: 'number', min: 1, max: 50, step: 1, hint: 'Leave empty for the standard limit of 20.' },
  { name: 'capacity', label: 'Travellers at the same time', type: 'number', min: 1, max: 1000, step: 1, hint: 'Counts confirmed bookings on the same dates. Leave empty for no limit.' },
  { name: 'description', label: 'Description', type: 'textarea', rows: 4, maxLength: 5000 },
  { name: 'highlights', label: 'Highlights', type: 'lines', hint: 'One per line.' },
  { name: 'inclusions', label: 'Included in the price', type: 'lines', hint: 'One per line.' },
  { name: 'exclusions', label: 'Not included', type: 'lines', hint: 'One per line.' },
  {
    name: 'extras', label: 'Optional extras', type: 'items', rowName: 'Extra', addLabel: 'Add an extra', hint: 'Customers can choose these when they book. The price is added to their total.',
    of: [{ name: 'name', label: 'Name', required: true, maxLength: 120 }, { name: 'priceUsd', label: 'Price (USD)', type: 'number', required: true, min: 0, step: '0.01' }, { name: 'per', label: 'Priced per', type: 'select', initial: 'person', options: [['person', 'Per person'], ['group', 'For the group']] }, { name: 'description', label: 'Description', maxLength: 400 }],
  },
  { name: 'unavailable', label: 'Closed dates', type: 'periods', hint: 'Booking requests that touch these dates are refused.' },
  { name: 'itinerary', label: 'Itinerary', type: 'items', rowName: 'Day', addLabel: 'Add a day', of: [{ name: 'title', label: 'title', maxLength: 200 }, { name: 'description', label: 'description', type: 'textarea', maxLength: 2000 }] },
  { name: 'images', label: 'Photos (the first is the main photo)', type: 'images', folder: 'packages' },
  ...SEO_FIELDS,
];
/** Packages added before the current portal kept some values under other names. */
const prepare = (p) => ({
  ...p, location: p.location || p.destination || '', images: [...new Set([p.heroImage, ...(p.images || [])].filter(Boolean))],
  itinerary: (p.itinerary || []).map((d) => ({ title: d.title || '', description: d.description || d.content || '' })),
});

export default function Packages(props) {
  const { packages, bookings } = useData();
  const open = (p) => bookings.data.filter((b) => b.packageId === p?.id && ['pending', 'confirmed'].includes(b.status)).length;
  return (
    <ContentPage {...props} type="packages" state={packages} name="packages" newLabel="New package" text={(p) => p.title} fields={FIELDS} prepare={prepare}
      searchText={(p) => `${p.title} ${p.location || ''} ${p.destination || ''}`} preview={(p) => `/package-detail.html?slug=${encodeURIComponent(p.slug || p.id.replace(/^package-/, ''))}`}
      empty="There are no packages in the database. The website is showing its built-in catalogue, and booking requests are refused until packages are added."
      remove={(p) => (open(p) ? `${open(p)} open booking${open(p) === 1 ? ' uses' : 's use'} this package. An administrator can bring it back from the Publishing page. To keep it but hide it, take it offline instead.` : null)}
      columns={[
        ['Package', (p) => p.title], ['Destination', (p) => p.location || p.destination], ['Days', (p) => p.durationDays], ['Price from', (p) => money(Number(p.priceFrom) || 0)],
        ['Extras', (p) => (p.extras || []).length], ['Rating', (p) => (p.reviewCount ? `${p.rating} (${p.reviewCount})` : 'No reviews')],
      ]} />
  );
}
