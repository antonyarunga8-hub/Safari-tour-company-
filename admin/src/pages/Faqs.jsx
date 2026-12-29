import ContentPage from '../components/ContentPage';
import { options } from '../components/records';
import { Button, useFeedback } from '../components/ui';
import { useSorted } from '../hooks/useData';
import { importStarter } from '../lib/api';
import { FAQ_TOPICS } from '../lib/options';

const FIELDS = [
  { name: 'question', label: 'Question', required: true, maxLength: 200, wide: true },
  { name: 'answer', label: 'Answer', type: 'textarea', rows: 6, maxLength: 3000, hint: 'Leave an empty line between paragraphs.' },
  { name: 'topic', label: 'Topic', type: 'select', required: true, options: options(FAQ_TOPICS) },
  { name: 'order', label: 'Position', type: 'number', min: 0, max: 1000, step: 1, hint: 'Lower numbers come first.' },
];
export default function Faqs(props) {
  const faqs = useSorted('faqs');
  const { run, busy } = useFeedback();
  return (
    <ContentPage {...props} type="faqs" state={faqs} name="questions" newLabel="New question" text={(f) => f.question} fields={FIELDS} defaults={{ topic: 'other', order: faqs.data.length }}
      searchText={(f) => `${f.question} ${f.answer}`} preview={() => '/faq.html'} empty="No questions yet. The website shows the five questions it was built with."
      note="Once you publish a question here, the website shows your list instead of the questions it was built with."
      tools={<Button disabled={busy} onClick={() => run(() => importStarter({ kind: 'faqs' }), 'The five current questions are here as drafts.')}>Add current questions</Button>}
      columns={[['Question', (f) => f.question], ['Topic', (f) => FAQ_TOPICS[f.topic]], ['Position', (f) => f.order]]} />
  );
}
