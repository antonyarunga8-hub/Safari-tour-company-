/** Labels and allowed steps shown in the portal. The server applies the same rules; a test compares the two. */
export const ROLES = {
  manager: ['Manager', 'Runs every team: approvals, merging, customer export and reports. Cannot change access, settings or delete records.'],
  sales: ['Sales and customer care', 'Customers, leads, bookings, inquiries, WhatsApp conversations and reply templates.'],
  suppliers: ['Supplier manager', 'Supplier applications, checks, documents, rates and booking services.'],
  content: ['Website editor', 'Packages, destinations, pages, photos and review moderation.'],
  marketing: ['Marketing', 'Campaigns, content calendar, briefs, captions and results. Cannot approve content.'],
  marketing_lead: ['Marketing lead', 'Everything in Marketing, and approves or returns content before it is published.'],
  operations: ['Operations', 'Prepares confirmed trips: traveller details, trip information and supplier services.'],
};
/** What each role opens; the same table as functions/lib/access.js. */
export const ROLE_AREAS = {
  sales: ['sales'], suppliers: ['suppliers'], content: ['content'], marketing: ['marketing'], marketing_lead: ['marketing', 'marketing_lead'], operations: ['operations'],
  manager: ['manager', 'sales', 'suppliers', 'content', 'marketing', 'marketing_lead', 'operations'],
};
export const AREAS = { general: 'General', sales: 'Sales and care', suppliers: 'Suppliers', content: 'Website', marketing: 'Marketing', operations: 'Operations' };
export const LEAD_STAGES = { new: 'New', contacted: 'Contacted', qualified: 'Qualified', proposal: 'Quote sent', won: 'Won', lost: 'Lost' };
export const LEAD_SOURCES = { website_inquiry: 'Website message', website_booking: 'Website booking', whatsapp: 'WhatsApp', phone: 'Phone', email: 'Email', referral: 'Referral', social: 'Social media', walk_in: 'Walk-in', agent: 'Travel agent', other: 'Other' };
export const PRIORITIES = { low: 'Low', normal: 'Normal', high: 'High' };
export const TASK_STATUS = { open: 'Open', in_progress: 'In progress', done: 'Done', cancelled: 'Cancelled' };
export const CARE_STATUS = { waiting_staff: 'Waiting for us', waiting_customer: 'Waiting for customer', resolved: 'Resolved' };
export const TEMPLATE_CHANNELS = { whatsapp: 'WhatsApp', email: 'Email', phone: 'Phone' };
export const TEMPLATE_CATEGORIES = { greeting: 'First contact', quote: 'Quote', booking: 'Booking', follow_up: 'Follow-up', pre_travel: 'Before travel', after_travel: 'After travel', support: 'Support', supplier: 'Suppliers' };
export const CONTACT_CHANNELS = { phone: 'Phone', email: 'Email', whatsapp: 'WhatsApp', meeting: 'Meeting', note: 'Note' };
export const SUPPLIER_TYPES = { accommodation: 'Lodge or hotel', camp: 'Camp', guide: 'Guide', driver: 'Driver', transport: 'Transport company', activity: 'Activity provider', tour_operator: 'Tour operator', other: 'Other' };
export const SUPPLIER_STATUS = { prospect: 'Prospect', applied: 'Applied', under_review: 'Under review', verified: 'Verified', active: 'Active', suspended: 'Suspended', rejected: 'Rejected' };
export const SUPPLIER_CHECKS = {
  registration: 'Business registration seen', licence: 'Operating licence seen', insurance: 'Insurance certificate seen', references: 'Trade references checked',
  siteVisit: 'Site visit done', agreement: 'Agreement signed', ratesAgreed: 'Rates agreed',
};
export const SERVICE_STATUS = { requested: 'Requested', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled' };
export const CHANNELS = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', whatsapp: 'WhatsApp', email: 'Email', website: 'Website' };
/** The same names as functions/visits.js counts. */
export const VISIT_PAGES = { home: 'Home', packages: 'Safaris', 'package-detail': 'One safari', destinations: 'Destinations', destination: 'One destination', gallery: 'Gallery', reviews: 'Reviews', about: 'About us', contact: 'Contact', faq: 'Questions', partners: 'Partners', page: 'Other pages' };
export const VISIT_SOURCES = { direct: 'Typed the address, or not known', google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo', yahoo: 'Yahoo', other_site: 'Another website' };
export const OBJECTIVES = { awareness: 'Awareness', leads: 'Leads', bookings: 'Bookings', retention: 'Past customers', partners: 'Partners' };
export const CAMPAIGN_STATUS = { planned: 'Planned', active: 'Active', completed: 'Completed', cancelled: 'Cancelled' };
export const CONTENT_STATUS = { draft: 'Draft', in_review: 'In review', changes_requested: 'Changes requested', approved: 'Approved', published: 'Published', cancelled: 'Cancelled' };
export const METRICS = { reach: 'Reach', impressions: 'Impressions', engagements: 'Engagements', clicks: 'Link clicks', spendUsd: 'Spend (USD)' };

export const STEPS = {
  suppliers: {
    prospect: ['under_review', 'rejected'], applied: ['under_review', 'rejected'], under_review: ['verified', 'rejected'],
    verified: ['active', 'suspended', 'rejected'], active: ['suspended'], suspended: ['under_review', 'active', 'rejected'], rejected: ['under_review'],
  },
  bookingServices: { requested: ['confirmed', 'declined', 'cancelled'], confirmed: ['cancelled'], declined: ['requested'], cancelled: ['requested'] },
  campaigns: { planned: ['active', 'cancelled'], active: ['completed', 'cancelled'], completed: ['active'], cancelled: ['planned'] },
  contentItems: {
    draft: ['in_review', 'cancelled'], in_review: ['approved', 'changes_requested', 'draft'], changes_requested: ['in_review', 'cancelled'],
    approved: ['published', 'draft', 'cancelled'], published: [], cancelled: ['draft'],
  },
};
export const verificationChecks = (type) => ['registration', 'licence', 'insurance', 'references', ...(['accommodation', 'camp'].includes(type) ? ['siteVisit'] : [])];

export const FUNCTIONS = {
  marketing_manager: ['Marketing manager', 'Plans campaigns, sets priorities and approves content.'],
  content_strategist: ['Content strategist', 'Decides themes and topics for each week.'],
  copywriter: ['Copywriter', 'Writes captions, emails and website text.'],
  graphic_designer: ['Graphic designer', 'Designs carousels, covers and layouts.'],
  photographer: ['Photographer and videographer', 'Takes and edits photos and videos, and keeps usage rights in order.'],
  social_manager: ['Social media manager', 'Publishes approved content and records the address.'],
  community_manager: ['Community and customer engagement manager', 'Answers comments and passes questions to sales.'],
  analyst: ['Marketing analyst', 'Enters results and reports what brought enquiries.'],
};
export const SUPPLIER_DOCUMENTS = { registration: 'Business registration', licence: 'Operating licence', insurance: 'Insurance certificate', tax: 'Tax document', agreement: 'Agreement', rates: 'Rate sheet', photo: 'Photo', other: 'Other' };
export const DOCUMENT_STATUS = { received: 'Not checked', accepted: 'Accepted', refused: 'Refused' };
export const CONSENT = { none: 'No people in it', agreed: 'People agreed', not_asked: 'Not asked yet' };
export const LICENCES = { own: 'Our own', licensed: 'Licensed', permission: 'Used with permission', unknown: 'Not known' };
export const FAQ_TOPICS = { booking: 'Booking', travel: 'Travel', safari: 'Safari', payment: 'Payment', other: 'Other' };
export const PROFILE_KINDS = { team: 'Team', guide: 'Guide' };
export const DRAFT_STATE = { draft: 'Draft', in_review: 'Waiting for review', changes_requested: 'Changes requested', scheduled: 'Scheduled' };
export const REQUEST_STATUS = { open: 'Waiting for our answer', approved: 'Agreed', declined: 'Declined', closed: 'Closed' };
export const QUOTE_STATUS = { sent: 'Sent', accepted: 'Accepted', declined: 'Declined', replaced: 'Out of date' };
export const ACCEPTED_BY = { phone: 'By phone', email: 'By email', whatsapp: 'On WhatsApp', in_person: 'In person' };
export const PAY_METHODS = { bank: 'Bank transfer', mpesa: 'M-Pesa', card_terminal: 'Card terminal', cash: 'Cash', cheque: 'Cheque', other: 'Other' };
export const CURRENCIES = { USD: 'USD', KES: 'KES', EUR: 'EUR', GBP: 'GBP' };
export const PAYMENT_STATUS = { recorded: 'Recorded', void: 'Corrected' };
export const REFUND_STATUS = { requested: 'Waiting for a manager', approved: 'Approved, not sent yet', declined: 'Declined', paid: 'Sent' };
/** What is known about an email, in the words staff see. The server keeps the same states (functions/lib/outbox.js). */
export const EMAIL_STATES = {
  sending: ['Being sent', 'We are handing it to the email service now.'],
  retry: ['Will be tried again', 'The email service could not take it. The system tries four more times within a day.'],
  accepted: ['Handed over', 'The email service took it. There is no report yet on whether it arrived.'],
  deferred: ['Delayed', 'Their mail server asked to try later. The email service keeps trying.'],
  refused: ['Refused for now', 'Their mail server refused it this time. A later email may arrive.'],
  delivered: ['Delivered', 'Their mail server accepted it. It can still be in the spam folder.'],
  bounced: ['Did not arrive', 'The address does not exist or refuses our email.'],
  dropped: ['Not sent', 'The address refused an earlier email, so nothing was sent.'],
  complained: ['Reported as spam', 'The person marked it as spam. Do not email them again.'],
  failed: ['Not sent', 'The email service did not accept it.'],
};
export const EMAIL_KINDS = {
  booking_received: 'Request received', booking_status: 'Booking news', quote: 'Quote', booking_changed: 'Trip changed', request_declined: 'Answer to a request', inquiry_received: 'Message received', review_request: 'Review request',
  supplier_received: 'Application received', supplier_request: 'Request for documents', team_alert: 'Alert to the team', task: 'New task', digest: 'Task email', summary: 'Daily summary',
};
export const RULES = {
  lead_follow_up: ['Lead follow-up due', 'Every person gets one task listing the leads to contact today.'],
  quiet_lead: ['Quiet lead', 'A task when nobody has touched an open lead for the set number of days.'],
  quote_follow_up: ['Quote follow-up', 'A task when a customer has not answered a quote.'],
  quote_expired: ['Quote ended', 'A task when a quote passes its last day without an answer.'],
  trips: ['Trips', 'Tasks before departure, and after return to close the booking and ask for a review.'],
  waiting_conversation: ['Waiting conversation', 'A task when a customer waits for a reply.'],
  escalate_conversation: ['Escalation', 'An urgent task for a manager when a customer waits too long.'],
  conversation_follow_up: ['Conversation follow-up', 'A task on the follow-up date of a conversation.'],
  supplier_documents: ['Supplier documents', 'A task before a licence or insurance expires.'],
  supplier_information: ['Supplier has not answered', 'A task a week after we asked a supplier for information.'],
  content: ['Marketing deadlines', 'Tasks for content that is due soon without approval, or has to be published today.'],
  data_retention: ['Old customer data', 'A monthly task listing how many inactive profiles to review. Nothing is erased automatically.'],
  scheduled_content: ['Scheduled website content', 'Publishes approved drafts at their chosen hour.'],
  review_emails: ['Review request email', 'Asks customers for a review after a completed trip.'],
  task_digest: ['Task email', 'Sends each person their open tasks in the morning.'],
  daily_summary: ['Daily summary', 'Totals for managers, in the portal and by email if switched on.'],
};
