import ContentPage from '../components/ContentPage';
import { BODY_HINT, SEO_FIELDS } from '../components/Publishing';
import { Button, useFeedback } from '../components/ui';
import { useData, useSorted } from '../hooks/useData';
import { importStarter } from '../lib/api';

const FIELDS = [
  { name: 'name', label: 'Name', required: true, maxLength: 120 },
  { name: 'country', label: 'Country', required: true, maxLength: 80 },
  { name: 'summary', label: 'Summary', type: 'textarea', rows: 2, maxLength: 300, hint: 'Shown on the destinations page.' },
  { name: 'body', label: 'Description', type: 'textarea', rows: 10, maxLength: 20000, hint: BODY_HINT },
  { name: 'highlights', label: 'Highlights', type: 'lines', hint: 'One per line.' },
  { name: 'bestTime', label: 'Best time to visit', maxLength: 300, wide: true },
  { name: 'heroImage', label: 'Main photo', type: 'image', folder: 'content' },
  { name: 'searchTerm', label: 'Word that finds its safaris', maxLength: 80, hint: 'Safaris with this word in their destination, title or itinerary are listed on the page.' },
  { name: 'order', label: 'Position in the list', type: 'number', min: 0, max: 1000 },
  ...SEO_FIELDS,
];

export default function Destinations(props) {
  const destinations = useSorted('destinations');
  const { packages } = useData();
  const { run, busy } = useFeedback();
  const matches = (d) => packages.data.filter((p) => p.isActive !== false && JSON.stringify([p.location, p.destination, p.title, p.itinerary]).toLowerCase().includes((d.searchTerm || d.name).toLowerCase())).length;
  return (
    <ContentPage {...props} type="destinations" state={destinations} name="destinations" newLabel="New destination" text={(d) => d.name} fields={FIELDS} defaults={{ order: 0 }}
      searchText={(d) => `${d.name} ${d.country}`} preview={(d) => `/destination.html?slug=${d.id}`}
      empty="No destinations yet. The website shows its destinations page once the first one is published."
      tools={<Button disabled={busy} onClick={() => run(() => importStarter({ kind: 'destinations' }), 'Drafts are in place for five destinations. Your own changes were kept.')}>Add starter drafts</Button>}
      columns={[['Name', (d) => d.name], ['Country', (d) => d.country], ['Safaris shown', matches]]} />
  );
}
