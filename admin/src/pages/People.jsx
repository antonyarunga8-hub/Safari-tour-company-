import ContentPage from '../components/ContentPage';
import { options } from '../components/records';
import { useSorted } from '../hooks/useData';
import { PROFILE_KINDS } from '../lib/options';

const FIELDS = [
  { name: 'name', label: 'Name', required: true, maxLength: 100 },
  { name: 'jobTitle', label: 'Role', maxLength: 100 },
  { name: 'kind', label: 'Shown as', type: 'select', required: true, options: options(PROFILE_KINDS) },
  { name: 'order', label: 'Position', type: 'number', min: 0, max: 1000, step: 1 },
  { name: 'bio', label: 'About them', type: 'textarea', rows: 5, maxLength: 1500 },
  { name: 'photo', label: 'Photo', type: 'image', folder: 'content' },
  { name: 'languages', label: 'Languages', type: 'lines', hint: 'One per line.' },
  { name: 'specialities', label: 'Knows best', type: 'lines', hint: 'One per line, for example "Birds of Amboseli".' },
  { name: 'consent', label: 'This person agreed to be shown on the website', type: 'checkbox', wide: true, hint: 'Needed before publishing. Take the profile offline if they change their mind.' },
];
export default function People(props) {
  const people = useSorted('teamProfiles');
  return (
    <ContentPage {...props} type="teamProfiles" state={people} name="profiles" newLabel="New profile" text={(p) => p.name} fields={FIELDS} defaults={{ kind: 'team', order: people.data.length }}
      searchText={(p) => `${p.name} ${p.jobTitle}`} preview={() => '/about.html'} empty="No profiles yet. Add only real people who agreed to be shown."
      note="Profiles are only for the website. They give nobody access to this portal."
      columns={[['Name', (p) => p.name], ['Role', (p) => p.jobTitle || 'Not given'], ['Shown as', (p) => PROFILE_KINDS[p.kind]], ['Agreed', (p) => (p.consent ? 'Yes' : 'Not yet')]]} />
  );
}
