import ContentPage from '../components/ContentPage';
import { useData, useSorted } from '../hooks/useData';
import { formatDay, today } from '../lib/format';

export default function Offers(props) {
  const offers = useSorted('offers');
  const { packages } = useData();
  const fields = [
    { name: 'title', label: 'Title', required: true, maxLength: 120, wide: true },
    { name: 'summary', label: 'Summary', type: 'textarea', rows: 2, maxLength: 300 },
    { name: 'terms', label: 'Conditions', type: 'textarea', maxLength: 2000, hint: 'Who can use it, on which dates, and what is not included.' },
    { name: 'packageId', label: 'Safari', type: 'select', blank: 'Any safari', options: packages.data.map((p) => [p.id, p.title]) },
    { name: 'order', label: 'Position', type: 'number', min: 0, max: 1000, step: 1 },
    { name: 'startDate', label: 'First day', type: 'date', hint: 'Leave empty to start as soon as it is published.' },
    { name: 'endDate', label: 'Last day', type: 'date', hint: 'The website hides it after this day.' },
    { name: 'image', label: 'Photo', type: 'image', folder: 'content' },
  ];
  return (
    <ContentPage {...props} type="offers" state={offers} name="offers" newLabel="New offer" text={(o) => o.title} fields={fields} defaults={{ order: 0 }}
      searchText={(o) => `${o.title} ${o.summary}`} preview={() => '/'} empty="No offers. The home page shows this section only while an offer is running."
      note="An offer is information for visitors. It does not change prices by itself: put the agreed price in the quote."
      columns={[['Offer', (o) => o.title], ['Safari', (o) => o.packageTitle || 'Any'], ['Dates', (o) => `${o.startDate ? formatDay(o.startDate) : 'Now'} to ${o.endDate ? formatDay(o.endDate) : 'not set'}`], ['Running', (o) => (o.status === 'published' && (!o.startDate || o.startDate <= today()) && o.endDate >= today() ? 'Yes' : 'No')]]} />
  );
}
