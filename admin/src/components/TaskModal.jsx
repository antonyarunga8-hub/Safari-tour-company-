import { AREAS, PRIORITIES, TASK_STATUS } from '../lib/options';
import { OpenLink, RecordModal, options } from './records';
import { useAuth } from '../hooks/useAuth';

export const RELATED = {
  customers: ['customers', 'customer'], leads: ['leads', 'lead'], bookings: ['bookings', 'booking'], conversations: ['care', 'conversation'],
  suppliers: ['suppliers', 'supplier'], campaigns: ['campaigns', 'campaign'], contentItems: ['calendar', 'content item'], contentDrafts: ['publishing', 'draft'],
};
export const RelatedLink = ({ task }) => {
  const [page, name] = RELATED[task.relatedType] || [];
  return page && task.relatedId ? <OpenLink href={`#${page}/${task.relatedId}`}>Open {name}</OpenLink> : null;
};

export default function TaskModal({ task, defaults, onClose }) {
  const { can } = useAuth();
  const areas = options(AREAS).filter(([area]) => area === 'general' || can(area));
  return (
    <RecordModal type="tasks" title={task ? 'Task' : 'New task'} subtitle={task && <RelatedLink task={task} />} record={task} onClose={onClose} success="Task saved."
      defaults={{ area: 'general', priority: 'normal', status: 'open', ...defaults }}
      extra={task ? {} : { relatedType: defaults?.relatedType || null, relatedId: defaults?.relatedId || null }}
      remove={{ name: 'this task' }}
      fields={[
        { name: 'title', label: 'What needs to be done', required: true, maxLength: 200, wide: true },
        { name: 'details', label: 'Details', type: 'textarea', maxLength: 3000 },
        { name: 'area', label: 'Team', type: 'select', required: true, options: areas },
        { name: 'assigneeUid', label: 'Assigned to', type: 'staff', area: (form) => form.area, hint: 'Lists people on the chosen team.' },
        { name: 'dueDate', label: 'Due date', type: 'date' },
        { name: 'priority', label: 'Priority', type: 'select', required: true, options: options(PRIORITIES) },
        { name: 'status', label: 'Status', type: 'select', required: true, options: options(TASK_STATUS) },
      ]} />
  );
}
