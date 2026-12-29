/** Labels and allowed steps shown in the portal. The server applies the same rules; a test compares the two. */
export const ROLES = {
  sales: ['Sales and customer care', 'Customers, leads, bookings, inquiries, WhatsApp conversations and reply templates.'],
  suppliers: ['Supplier manager', 'Supplier applications, checks, documents, rates and booking services.'],
  content: ['Website editor', 'Packages, destinations, pages, photos and review moderation.'],
  marketing: ['Marketing', 'Campaigns, content calendar, briefs, captions and results. Cannot approve content.'],
  marketing_lead: ['Marketing lead', 'Everything in Marketing, and approves or returns content before it is published.'],
};
export const AREAS = { general: 'General', sales: 'Sales and care', suppliers: 'Suppliers', content: 'Website', marketing: 'Marketing' };
export const LEAD_STAGES = { new: 'New', contacted: 'Contacted', qualified: 'Qualified', proposal: 'Quote sent', won: 'Won', lost: 'Lost' };
export const LEAD_SOURCES = { website_inquiry: 'Website message', website_booking: 'Website booking', whatsapp: 'WhatsApp', phone: 'Phone', email: 'Email', referral: 'Referral', social: 'Social media', walk_in: 'Walk-in', agent: 'Travel agent', other: 'Other' };
export const PRIORITIES = { low: 'Low', normal: 'Normal', high: 'High' };
export const TASK_STATUS = { open: 'Open', in_progress: 'In progress', done: 'Done', cancelled: 'Cancelled' };
export const CARE_STATUS = { waiting_staff: 'Waiting for us', waiting_customer: 'Waiting for customer', resolved: 'Resolved' };
export const TEMPLATE_CHANNELS = { whatsapp: 'WhatsApp', email: 'Email', phone: 'Phone' };
export const TEMPLATE_CATEGORIES = { greeting: 'First contact', quote: 'Quote', booking: 'Booking', follow_up: 'Follow-up', pre_travel: 'Before travel', after_travel: 'After travel', support: 'Support', supplier: 'Suppliers' };
export const CONTACT_CHANNELS = { phone: 'Phone', email: 'Email', whatsapp: 'WhatsApp', meeting: 'Meeting', note: 'Note' };
export const SUPPLIER_TYPES = { accommodation: 'Accommodation', guide: 'Guide', transport: 'Transport', activity: 'Activity provider', other: 'Other' };
export const SUPPLIER_STATUS = { prospect: 'Prospect', applied: 'Applied', under_review: 'Under review', verified: 'Verified', active: 'Active', suspended: 'Suspended', rejected: 'Rejected' };
export const SUPPLIER_CHECKS = {
  registration: 'Business registration seen', licence: 'Operating licence seen', insurance: 'Insurance certificate seen', references: 'Trade references checked',
  siteVisit: 'Site visit done', agreement: 'Agreement signed', ratesAgreed: 'Rates agreed',
};
export const SERVICE_STATUS = { requested: 'Requested', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled' };
export const CHANNELS = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', whatsapp: 'WhatsApp', email: 'Email', website: 'Website' };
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
export const verificationChecks = (type) => ['registration', 'licence', 'insurance', 'references', ...(type === 'accommodation' ? ['siteVisit'] : [])];
