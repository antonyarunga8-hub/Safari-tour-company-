/**
 * Definitions of every operating record: who may change it, what is valid, and which
 * steps are allowed. saveRecord in operations.js applies them inside one transaction.
 *
 *   areas      roles that may write (any of them)
 *   fields     what a client may send
 *   steps      allowed status changes
 *   guard      checks on the merged record: ({ before, next, changes, actor, creating })
 *   derive     extra fields set by the server
 *   publish    the field and value that make a record public. Editors work on a draft copy of a
 *              public record (functions/content.js), and approval can be required
 *   revisions  keep the replaced version: true for every change, or a list of fields that matter
 *   log        a history entry written in the same transaction
 *   after      notices sent once the change is saved
 */
const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue } = require('firebase-admin/firestore');
const { ValidationError } = require('./validation');
const { F, slugify, phoneDigits } = require('./fields');
const { hash } = require('./booking');
const { today } = require('./dates');

const refuse = (message) => { throw new HttpsError('failed-precondition', message); };
const invalid = (field, message) => { throw new ValidationError(field, message); };
const ordered = (next, from, to) => { if (next[from] && next[to] && next[to] < next[from]) invalid(to, 'The end date is before the start date.'); };

/** Tells people that a record is now theirs. `fields`: which fields name a person, and what they are then. */
const assigned = ({ before, next, actor, fields, id, link }) => {
  const parts = new Map();
  for (const [field, part] of Object.entries(fields)) {
    const uid = next[field];
    if (uid && uid !== (before && before[field]) && uid !== actor.actorUid) parts.set(uid, [...(parts.get(uid) || []), part]);
  }
  return [...parts].map(([uid, names]) => [`assigned_${id}_${uid}_${Date.now()}`, { uid, title: `You are now ${names.join(' and ')}: ${next.title}`, link }]);
};
const PAPERS = [['licenceExpiry', 'licence'], ['insuranceExpiry', 'insurance']];

const LEAD_STAGES = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost'];
const LEAD_SOURCES = ['website_inquiry', 'website_booking', 'whatsapp', 'phone', 'email', 'referral', 'social', 'walk_in', 'agent', 'other'];
const SUPPLIER_TYPES = ['accommodation', 'camp', 'guide', 'driver', 'transport', 'activity', 'tour_operator', 'other'];
/** One person or vehicle cannot serve two groups on the same day. */
const SINGLE_USE = ['guide', 'driver', 'transport'];
const CHANNELS = ['instagram', 'facebook', 'linkedin', 'tiktok', 'youtube', 'x', 'whatsapp', 'email', 'website'];
/** Marketing department functions. A person can hold several; an empty one is shown as not filled. */
const FUNCTIONS = ['marketing_manager', 'content_strategist', 'copywriter', 'graphic_designer', 'photographer', 'social_manager', 'community_manager', 'analyst'];
const AUTOMATION_RULES = [
  'lead_follow_up', 'quiet_lead', 'quote_follow_up', 'quote_expired', 'trips', 'waiting_conversation', 'escalate_conversation', 'conversation_follow_up',
  'supplier_documents', 'supplier_information', 'content', 'data_retention', 'scheduled_content', 'review_emails', 'task_digest', 'daily_summary',
];
const METRICS = ['reach', 'impressions', 'engagements', 'clicks', 'spendUsd'];
const CHECKS = ['registration', 'licence', 'insurance', 'references', 'siteVisit', 'agreement', 'ratesAgreed'];
/** Pages whose files ship with the site. Their text can be changed but not removed. */
const BUILT_IN_PAGES = ['home', 'packages', 'destinations', 'gallery', 'reviews', 'about', 'contact', 'faq', 'partners', 'privacy', 'terms'];

const verificationChecks = (type) => ['registration', 'licence', 'insurance', 'references', ...(['accommodation', 'camp'].includes(type) ? ['siteVisit'] : [])];

const publishing = {
  draft: ['published'],
  published: ['draft'],
};
const byStatus = { field: 'status', on: 'published', off: 'draft' };
const isLive = ({ publish }, record) => Boolean(record) && (record[publish.field] === undefined ? Boolean(publish.missing) : record[publish.field] === publish.on);
const STATUS = F.choice('Status', { of: ['draft', 'published'], initial: 'draft' });
/** How the page looks in search results and when shared. */
const SEO = {
  seoTitle: F.text('Search title', { max: 70 }),
  seoDescription: F.text('Search description', { max: 170 }),
  socialTitle: F.text('Sharing title', { max: 90 }),
  socialDescription: F.text('Sharing description', { max: 200 }),
  socialImage: F.image('Sharing photo'),
};

const RECORDS = {
  customers: {
    areas: ['sales'],
    fields: {
      name: F.text('Name', { required: true, max: 100 }),
      email: F.email('Email address'),
      phone: F.phone('Phone number'),
      country: F.text('Country', { max: 80 }),
      tags: F.list('Tags', { max: 15, itemMax: 40 }),
      source: F.choice('Source', { of: LEAD_SOURCES, initial: 'other' }),
      ownerUid: F.staff('Owner', { area: 'sales' }),
      marketingConsent: F.flag('Marketing consent'),
      notes: F.text('Notes', { max: 5000, multiline: true }),
    },
    newId: (data) => customerId(data),
    duplicate: 'A customer with this email or phone number already exists.',
    guard: ({ next }) => { if (!next.email && !next.phone) invalid('email', 'Enter an email address or a phone number.'); },
    derive: ({ next }) => ({ phoneDigits: phoneDigits(next.phone) }),
    label: () => null, // customer names stay out of the activity log
  },

  leads: {
    areas: ['sales'],
    fields: {
      title: F.text('Title', { required: true, max: 200 }),
      customerId: F.ref('Customer', { required: true, collection: 'customers' }),
      source: F.choice('Source', { of: LEAD_SOURCES, initial: 'other' }),
      stage: F.choice('Stage', { of: LEAD_STAGES, initial: 'new' }),
      valueUsd: F.number('Expected value'),
      packageId: F.ref('Safari', { collection: 'packages' }),
      travelDate: F.date('Travel date'),
      guests: F.number('Travellers', { min: 1, max: 200, whole: true }),
      ownerUid: F.staff('Owner', { area: 'sales' }),
      nextFollowUp: F.date('Next follow-up'),
      lostReason: F.text('Reason lost', { max: 500 }),
      notes: F.text('Notes', { max: 5000, multiline: true }),
    },
    guard: ({ next }) => { if (next.stage === 'lost' && !next.lostReason) invalid('lostReason', 'Say why this lead was lost.'); },
    derive: ({ before, next, refs }) => ({
      ...(refs.customerId ? { customerName: refs.customerId.name } : {}),
      ...(!before || before.stage !== next.stage ? {
        stageChangedAt: FieldValue.serverTimestamp(),
        closedAt: ['won', 'lost'].includes(next.stage) ? FieldValue.serverTimestamp() : null,
      } : {}),
    }),
    after: ({ id, before, next, actor }) => assigned({ before, next, actor, fields: { ownerUid: 'responsible for a lead' }, id, link: `#leads/${id}` }),
    label: (r) => (r.bookingId || r.inquiryId ? null : r.source),
  },

  tasks: {
    areas: (data) => (data.area === 'general' ? [] : [data.area]),
    fields: {
      title: F.text('Title', { required: true, max: 200 }),
      details: F.text('Details', { max: 3000, multiline: true }),
      area: F.choice('Team', { required: true, of: ['general', 'sales', 'suppliers', 'content', 'marketing', 'operations'] }),
      priority: F.choice('Priority', { of: ['low', 'normal', 'high'], initial: 'normal' }),
      status: F.choice('Status', { of: ['open', 'in_progress', 'done', 'cancelled'], initial: 'open' }),
      dueDate: F.date('Due date'),
      assigneeUid: F.staff('Assigned to', { area: (next) => next.area }),
      relatedType: F.choice('Related record', { of: ['customers', 'leads', 'bookings', 'conversations', 'suppliers', 'campaigns', 'contentItems', 'contentDrafts'] }),
      relatedId: F.ref('Related record'),
    },
    derive: ({ before, next }) => (!before || before.status !== next.status
      ? { completedAt: next.status === 'done' ? FieldValue.serverTimestamp() : null } : {}),
    defaults: { origin: 'staff' },
    label: (r) => r.type || r.area,
  },

  conversations: {
    areas: ['sales'],
    noCreate: true, // started by careMessage or the WhatsApp webhook
    fields: {
      subject: F.text('Subject', { max: 200 }),
      status: F.choice('Status', { required: true, of: ['waiting_staff', 'waiting_customer', 'resolved'] }),
      assigneeUid: F.staff('Assigned to', { area: 'sales' }),
      followUpDate: F.date('Follow up on'),
      priority: F.choice('Priority', { of: ['normal', 'urgent'], initial: 'normal' }),
      escalated: F.flag('With a manager'),
      escalationNote: F.text('Why a manager is needed', { max: 1000, multiline: true }),
    },
    guard: ({ next, changes }) => { if (changes.escalated && !next.escalationNote) invalid('escalationNote', 'Say what the manager needs to decide.'); },
    derive: ({ before, changes, actor }) => (changes.escalated !== undefined && changes.escalated !== Boolean(before.escalated)
      ? { escalatedAt: changes.escalated ? FieldValue.serverTimestamp() : null, escalatedBy: changes.escalated ? actor.actorUid : null } : {}),
    after: ({ id, before, next, actor }) => [
      ...(next.escalated && !(before && before.escalated) ? [[`escalated_${id}_${Date.now()}`, { area: 'manager', except: actor.actorUid, title: 'A conversation needs a manager', link: `#care/${id}` }]] : []),
      ...(next.assigneeUid && next.assigneeUid !== before.assigneeUid && next.assigneeUid !== actor.actorUid ? [[`care_${id}_${Date.now()}`, { uid: next.assigneeUid, title: 'A conversation was assigned to you', link: `#care/${id}` }]] : []),
    ],
    label: (r) => r.channel,
  },

  messageTemplates: {
    areas: ['sales'],
    fields: {
      name: F.text('Name', { required: true, max: 100 }),
      channel: F.choice('Channel', { required: true, of: ['whatsapp', 'email', 'phone'] }),
      category: F.choice('Category', { required: true, of: ['greeting', 'quote', 'booking', 'follow_up', 'pre_travel', 'after_travel', 'support', 'supplier'] }),
      body: F.text('Message', { required: true, max: 2000, multiline: true }),
      isActive: F.flag('In use', { initial: true }),
      approved: F.flag('Approved'),
      // Meta approves the exact words under a name of its own. Needed only for sending through the API.
      metaName: F.text('Name at Meta', { max: 120 }),
      metaLanguage: F.text('Language at Meta', { max: 10 }),
      metaApproved: F.flag('Approved by Meta'),
    },
    // Approval covers the exact words, so new words need a new approval.
    adjust: ({ before, changes }) => {
      if (before && changes.body !== undefined && changes.body !== before.body) { if (changes.approved === undefined) changes.approved = false; if (changes.metaApproved === undefined) changes.metaApproved = false; }
      // Another name, language or channel is another template at Meta.
      if (before && changes.metaApproved === undefined && ['metaName', 'metaLanguage', 'channel'].some((k) => changes[k] !== undefined && changes[k] !== (before[k] || ''))) changes.metaApproved = false;
    },
    guard: ({ before, next, changes, actor }) => {
      if (next.approved && (!before || changes.approved) && !actor.can('manager')) throw new HttpsError('permission-denied', 'Only a manager can approve a template.');
      if (next.metaName && !/^[a-z0-9_]+$/.test(next.metaName)) invalid('metaName', 'Meta names use small letters, digits and _ only.');
      if (next.metaLanguage && !/^[a-z]{2,3}(_[A-Z]{2})?$/.test(next.metaLanguage)) invalid('metaLanguage', 'Write the language like en or en_US.');
      if (next.metaApproved && (!before || changes.metaApproved) && !actor.can('manager')) throw new HttpsError('permission-denied', 'Only a manager can record that Meta approved a template.');
      if (next.metaApproved && !(next.channel === 'whatsapp' && next.metaName && next.metaLanguage)) invalid('metaApproved', 'Add the name and language this template has at Meta first.');
    },
    derive: ({ before, next, actor }) => (Boolean(before && before.approved) !== Boolean(next.approved)
      ? { approvedBy: next.approved ? actor.actorUid : null, approvedAt: next.approved ? FieldValue.serverTimestamp() : null } : {}),
    label: (r) => r.name,
  },

  suppliers: {
    areas: ['suppliers'],
    fields: {
      name: F.text('Business name', { required: true, max: 150 }),
      type: F.choice('Type', { required: true, of: SUPPLIER_TYPES }),
      status: F.choice('Status', { of: ['prospect', 'applied', 'under_review', 'verified', 'active', 'suspended', 'rejected'], initial: 'prospect' }),
      contactName: F.text('Contact person', { max: 100 }),
      email: F.email('Email address'),
      phone: F.phone('Phone number'),
      country: F.text('Country', { max: 80 }),
      location: F.text('Location', { max: 200 }),
      operatingAreas: F.list('Operating areas', { max: 30, itemMax: 80 }),
      unavailable: F.periods('Dates not available'),
      website: F.url('Website'),
      services: F.text('Services', { max: 3000, multiline: true }),
      capacity: F.number('Capacity', { max: 10000, whole: true }),
      languages: F.list('Languages', { max: 15, itemMax: 40 }),
      licenceNumber: F.text('Licence number', { max: 100 }),
      licenceExpiry: F.date('Licence expiry'),
      insuranceExpiry: F.date('Insurance expiry'),
      rateNotes: F.text('Agreed rates', { max: 3000, multiline: true }),
      notes: F.text('Notes', { max: 5000, multiline: true }),
      ownerUid: F.staff('Relationship owner', { area: 'suppliers' }),
      checks: F.checks('Onboarding steps', { keys: CHECKS }),
      decisionNote: F.text('Reason', { max: 1000 }),
    },
    steps: {
      prospect: ['under_review', 'rejected'],
      applied: ['under_review', 'rejected'],
      under_review: ['verified', 'rejected'],
      verified: ['active', 'suspended', 'rejected'],
      active: ['suspended'],
      suspended: ['under_review', 'active', 'rejected'],
      rejected: ['under_review'],
    },
    startsAs: ['prospect'],
    guard: ({ before, next, changes }) => {
      const missing = (keys) => keys.filter((key) => !(next.checks || {})[key]);
      const names = { siteVisit: 'site visit', ratesAgreed: 'agreed rates' };
      const list = (keys) => keys.map((k) => names[k] || k).join(', ');
      const cleared = before && ['verified', 'active'].includes(next.status);
      if (cleared && (changes.status || changes.checks || changes.type)) {
        const open = missing(verificationChecks(next.type));
        if (open.length) refuse(`Finish these onboarding steps first: ${list(open)}.`);
      }
      if (cleared && changes.status) {
        for (const [field, label] of PAPERS) {
          if (!next[field]) invalid(field, `Enter the ${label} expiry date first.`);
          if (next[field] < today()) invalid(field, `The ${label} has expired.`);
        }
      } else if (cleared) {
        // Without a date nobody would be reminded.
        for (const [field, label] of PAPERS) if (before[field] && !next[field]) invalid(field, `Keep the ${label} expiry date while this supplier is in use.`);
      }
      if (next.status === 'active' && (changes.status || changes.checks)) {
        const open = missing(['agreement', 'ratesAgreed']);
        if (open.length) refuse(`Finish these onboarding steps first: ${list(open)}.`);
      }
      if (['rejected', 'suspended'].includes(changes.status) && !changes.decisionNote) invalid('decisionNote', 'Give a reason.');
    },
    derive: ({ before, next, changes, actor }) => {
      if (!changes.checks) return {};
      const log = { ...((before && before.checkLog) || {}) };
      for (const key of CHECKS) {
        const was = Boolean(before && before.checks && before.checks[key]);
        if (was !== Boolean(next.checks[key])) log[key] = { done: Boolean(next.checks[key]), by: actor.actorUid, at: new Date().toISOString() };
      }
      return { checkLog: log };
    },
    log: ({ id, before, next, changes, actor }) => (!before || before.status !== next.status ? ['supplierEvents', {
      supplierId: id, kind: 'status', from: before ? before.status : null, to: next.status, body: changes.decisionNote || '', channel: null, direction: 'internal', by: actor.actorUid,
    }] : null),
    label: (r) => r.name,
  },

  bookingServices: {
    areas: ['sales', 'suppliers', 'operations'],
    fields: {
      bookingId: F.ref('Booking', { required: true, collection: 'bookings' }),
      supplierId: F.ref('Supplier', { required: true, collection: 'suppliers' }),
      startDate: F.date('Start date', { required: true }),
      endDate: F.date('End date', { required: true }),
      costUsd: F.number('Cost'),
      status: F.choice('Status', { of: ['requested', 'confirmed', 'declined', 'cancelled'], initial: 'requested' }),
      notes: F.text('Notes', { max: 1000, multiline: true }),
    },
    steps: { requested: ['confirmed', 'declined', 'cancelled'], confirmed: ['cancelled'], declined: ['requested'], cancelled: ['requested'] },
    startsAs: ['requested'],
    guard: ({ before, next, refs, creating, changes, siblings }) => {
      ordered(next, 'startDate', 'endDate');
      if (!creating && ['bookingId', 'supplierId'].some((key) => changes[key] && changes[key] !== before[key])) refuse('Cancel this and request the other supplier instead.');
      if ((creating || changes.status) && ['requested', 'confirmed'].includes(next.status)) {
        if (refs.supplierId.status !== 'active') refuse('Only active suppliers can be used. Finish onboarding first.');
        if (['cancelled', 'completed'].includes(refs.bookingId.status)) refuse(`This booking is ${refs.bookingId.status}.`);
      }
      if (!['requested', 'confirmed'].includes(next.status) || !(creating || changes.status || changes.startDate || changes.endDate)) return;
      const supplier = refs.supplierId;
      for (const [field, label] of PAPERS) if (supplier[field] && supplier[field] < next.endDate) refuse(`${supplier.name}: the ${label} ends on ${supplier[field]}, before this service does. Ask for the renewed document first.`);
      const closed = (supplier.unavailable || []).find((p) => p.from <= next.endDate && p.to >= next.startDate);
      if (closed) refuse(`${supplier.name} is not available from ${closed.from} to ${closed.to}.`);
      if (next.status !== 'confirmed') return;
      const overlapping = siblings.filter((s) => s.status === 'confirmed' && s.startDate <= next.endDate && s.endDate >= next.startDate);
      // Lodges and activities can host several groups, up to their capacity.
      if (SINGLE_USE.includes(supplier.type)) {
        if (overlapping.length) refuse(`${supplier.name} is already confirmed from ${overlapping[0].startDate} to ${overlapping[0].endDate}.`);
      } else if (supplier.capacity) {
        const taken = overlapping.reduce((sum, s) => sum + (Number(s.guests) || 0), 0);
        const guests = Number(refs.bookingId.guests) || 0;
        if (taken + guests > supplier.capacity) refuse(`${supplier.name} has room for ${supplier.capacity}. ${taken} are already confirmed on these dates and this trip has ${guests}.`);
      }
    },
    siblings: (next) => ['supplierId', next.supplierId],
    derive: ({ refs }) => ({ supplierName: refs.supplierId.name, supplierType: refs.supplierId.type, bookingReference: refs.bookingId.reference || null, guests: Number(refs.bookingId.guests) || null }),
    label: (r) => `${r.supplierName || ''} ${r.bookingReference || ''}`.trim(),
  },

  destinations: {
    areas: ['content'],
    revisions: true,
    fields: {
      name: F.text('Name', { required: true, max: 120 }),
      country: F.text('Country', { required: true, max: 80 }),
      summary: F.text('Summary', { max: 300 }),
      body: F.text('Description', { max: 20000, multiline: true }),
      bestTime: F.text('Best time to visit', { max: 300 }),
      highlights: F.list('Highlights', { max: 20 }),
      heroImage: F.image('Main photo'),
      searchTerm: F.text('Package search word', { max: 80 }),
      ...SEO,
      order: F.number('Position', { max: 1000, initial: 0 }),
      status: STATUS,
    },
    steps: publishing,
    publish: byStatus,
    newId: (data) => slugify(data.name),
    duplicate: 'A destination with this name already exists.',
    guard: ({ next }) => {
      if (next.status !== 'published') return;
      if (!next.summary) invalid('summary', 'Write a summary before publishing.');
      if (!next.heroImage) invalid('heroImage', 'Add a main photo before publishing.');
    },
    label: (r) => r.name,
  },

  pages: {
    areas: ['content'],
    revisions: true,
    fields: {
      title: F.text('Title', { required: true, max: 120 }),
      heroTitle: F.text('Heading', { max: 120 }),
      heroText: F.text('Introduction', { max: 400 }),
      heroImage: F.image('Main photo'),
      body: F.text('Text', { max: 50000, multiline: true }),
      ...SEO,
      showInFooter: F.flag('Link in the footer'),
      status: STATUS,
    },
    steps: publishing,
    publish: byStatus,
    allowId: (id) => BUILT_IN_PAGES.includes(id),
    newId: (data) => slugify(data.title),
    duplicate: 'A page with this title already exists.',
    guard: ({ id, next, creating, ownId }) => {
      if (creating && !ownId && BUILT_IN_PAGES.includes(id)) invalid('title', 'That name belongs to a built-in page. Edit that page instead.');
      if (next.status === 'published' && !BUILT_IN_PAGES.includes(id) && !next.body) invalid('body', 'Write the page before publishing it.');
    },
    derive: ({ id }) => ({ builtIn: BUILT_IN_PAGES.includes(id) }),
    label: (r) => r.title,
  },

  packages: {
    areas: ['content'],
    revisions: true,
    fields: {
      title: F.text('Title', { required: true, max: 200 }),
      location: F.text('Destination', { required: true, max: 200 }),
      description: F.text('Description', { max: 5000, multiline: true }),
      priceFrom: F.number('Price per person', { required: true, min: 1, max: 1000000 }),
      durationDays: F.number('Duration', { required: true, min: 1, max: 60, whole: true }),
      maxGuests: F.number('Largest group', { min: 1, max: 50, whole: true }),
      capacity: F.number('Travellers at the same time', { min: 1, max: 1000, whole: true }),
      unavailable: F.periods('Closed dates'),
      highlights: F.list('Highlights', { max: 30 }),
      inclusions: F.list('Included', { max: 40 }),
      exclusions: F.list('Not included', { max: 40 }),
      extras: F.items('Optional extras', { max: 20, of: {
        name: F.text('Name of the extra', { required: true, max: 120 }),
        description: F.text('Description of the extra', { max: 400 }),
        priceUsd: F.number('Price of the extra', { required: true, max: 100000 }),
        per: F.choice('Priced per', { of: ['person', 'group'], initial: 'person' }),
      } }),
      itinerary: F.items('Itinerary', { max: 60, of: { title: F.text('Day title', { max: 200 }), description: F.text('Day description', { max: 2000, multiline: true }) } }),
      images: F.images('Photos'),
      ...SEO,
      isActive: F.flag('Published'),
    },
    // Packages saved before this switch existed are public.
    publish: { field: 'isActive', on: true, off: false, missing: true },
    newId: (data) => { const slug = slugify(data.title); return slug && `package-${slug}`; },
    duplicate: 'A package with this title already exists. Choose a different title.',
    guard: ({ next }) => {
      if ((next.itinerary || []).length > next.durationDays) invalid('itinerary', `The itinerary has ${next.itinerary.length} days but the safari lasts ${next.durationDays}.`);
      const names = (next.extras || []).map((e) => e.name.toLowerCase());
      if (new Set(names).size !== names.length) invalid('extras', 'Two optional extras have the same name.');
      if (next.isActive !== false && !(next.images || []).length && !next.heroImage) invalid('images', 'Add at least one photo before publishing.');
    },
    derive: ({ before, next, changes }) => ({ ...(before ? {} : { slug: slugify(next.title) }), ...(changes.images ? { heroImage: changes.images[0] || '' } : {}) }),
    label: (r) => r.title,
  },

  gallery: {
    areas: ['content'],
    revisions: true,
    fields: {
      imageUrl: F.image('Photo', { required: true }),
      caption: F.text('Caption', { required: true, max: 300 }),
      alt: F.text('Description for people who cannot see it', { max: 300 }),
      credit: F.text('Photographer or source', { max: 150 }),
      tags: F.list('Categories', { max: 15, itemMax: 40 }),
      order: F.number('Position', { max: 100000, initial: 0 }),
      hidden: F.flag('Hidden from the website'),
    },
    publish: { field: 'hidden', on: false, off: true, missing: true },
    label: (r) => r.caption,
  },

  faqs: {
    areas: ['content'],
    revisions: true,
    fields: {
      question: F.text('Question', { required: true, max: 200 }),
      answer: F.text('Answer', { max: 3000, multiline: true }),
      topic: F.choice('Topic', { of: ['booking', 'travel', 'safari', 'payment', 'other'], initial: 'other' }),
      order: F.number('Position', { max: 1000, initial: 0 }),
      status: STATUS,
    },
    steps: publishing,
    publish: byStatus,
    guard: ({ next }) => { if (next.status === 'published' && !next.answer) invalid('answer', 'Write the answer before publishing.'); },
    label: (r) => r.question,
  },

  teamProfiles: {
    areas: ['content'],
    revisions: true,
    fields: {
      name: F.text('Name', { required: true, max: 100 }),
      jobTitle: F.text('Role', { max: 100 }),
      kind: F.choice('Shown as', { of: ['team', 'guide'], initial: 'team' }),
      bio: F.text('About them', { max: 1500, multiline: true }),
      photo: F.image('Photo'),
      languages: F.list('Languages', { max: 15, itemMax: 40 }),
      specialities: F.list('Knows best', { max: 15, itemMax: 80 }),
      consent: F.flag('Agreed to be shown'),
      order: F.number('Position', { max: 1000, initial: 0 }),
      status: STATUS,
    },
    steps: publishing,
    publish: byStatus,
    guard: ({ next }) => {
      if (next.status !== 'published') return;
      if (!next.consent) invalid('consent', 'This person has to agree before their profile is public.');
      if (!next.jobTitle) invalid('jobTitle', 'Enter their role before publishing.');
    },
    label: (r) => r.name,
  },

  offers: {
    areas: ['content'],
    revisions: true,
    fields: {
      title: F.text('Title', { required: true, max: 120 }),
      summary: F.text('Summary', { max: 300 }),
      terms: F.text('Conditions', { max: 2000, multiline: true }),
      packageId: F.ref('Safari', { collection: 'packages' }),
      startDate: F.date('First day'),
      endDate: F.date('Last day'),
      image: F.image('Photo'),
      order: F.number('Position', { max: 1000, initial: 0 }),
      status: STATUS,
    },
    steps: publishing,
    publish: byStatus,
    guard: ({ next }) => {
      ordered(next, 'startDate', 'endDate');
      if (next.status !== 'published') return;
      if (!next.summary) invalid('summary', 'Write a summary before publishing.');
      if (!next.terms) invalid('terms', 'Write the conditions, so customers know exactly what is offered.');
      if (!next.endDate) invalid('endDate', 'Set the last day of the offer.');
    },
    derive: ({ refs, next }) => ({ packageTitle: next.packageId ? (refs.packageId || {}).title || null : null, packageSlug: next.packageId ? (refs.packageId || {}).slug || null : null }),
    label: (r) => r.title,
  },

  media: {
    areas: ['content', 'marketing'],
    fields: {
      url: F.image('Photo', { required: true }),
      alt: F.text('Description', { max: 300 }),
      credit: F.text('Photographer or source', { max: 150 }),
      licence: F.choice('Right to use it', { of: ['own', 'licensed', 'permission', 'unknown'], initial: 'unknown' }),
      peopleConsent: F.choice('People in the photo', { of: ['none', 'agreed', 'not_asked'], initial: 'none' }),
      tags: F.list('Tags', { max: 15, itemMax: 40 }),
    },
    newId: (data) => mediaId(data.url),
    allowId: (id) => /^m_[a-f0-9]{30}$/.test(id),
    guard: ({ id, next }) => { if (id !== mediaId(next.url)) invalid('url', 'The photo cannot be changed. Upload the other photo instead.'); },
    label: () => 'Photo details',
  },

  siteSettings: {
    areas: ['admin'],
    collection: 'settings',
    fixedId: 'site',
    fields: {
      phoneDisplay: F.phone('Phone number'),
      whatsapp: F.phone('WhatsApp number'),
      email: F.email('Email address'),
      address: F.text('Office address', { max: 300, multiline: true }),
      facebook: F.url('Facebook'),
      instagram: F.url('Instagram'),
      linkedin: F.url('LinkedIn'),
      x: F.url('X'),
      tiktok: F.url('TikTok'),
      youtube: F.url('YouTube'),
      announcement: F.text('Announcement', { max: 200 }),
      // The website then asks each visitor before it counts anything.
      visitorStats: F.flag('Count visits'),
    },
    label: () => 'Contact details',
  },

  /** Records of money that staff received elsewhere. It does not take payments. */
  financeSettings: { areas: ['admin'], collection: 'settings', fixedId: 'finance', fields: { records: F.flag('Payment records') }, label: () => 'Payment records' },
  socialSettings: { areas: ['admin'], collection: 'settings', fixedId: 'social', fields: { posting: F.flag('Posting to social networks') }, label: () => 'Posting to social networks' },

  automationSettings: {
    areas: ['admin'],
    collection: 'settings',
    fixedId: 'automation',
    fields: {
      enabled: F.flag('Daily automation', { initial: true }),
      firstReplyDays: F.number('First reply', { min: 0, max: 14, whole: true, initial: 1 }),
      quietLeadDays: F.number('Quiet lead', { min: 1, max: 60, whole: true, initial: 5 }),
      quoteFollowUpDays: F.number('Quote follow-up', { min: 1, max: 30, whole: true, initial: 3 }),
      preTripDays: F.number('Before departure', { min: 1, max: 90, whole: true, initial: 14 }),
      expiryWarningDays: F.number('Document expiry warning', { min: 1, max: 180, whole: true, initial: 30 }),
      contentLeadDays: F.number('Content approval warning', { min: 1, max: 30, whole: true, initial: 3 }),
      reviewRequestEmail: F.flag('Review request email', { initial: false }),
      salesUid: F.staff('Default sales person', { area: 'sales' }),
      suppliersUid: F.staff('Default supplier manager', { area: 'suppliers' }),
      marketingUid: F.staff('Default marketer', { area: 'marketing' }),
      managerUid: F.staff('Manager for escalations', { area: 'manager' }),
      runHour: F.number('Hour of the daily run', { min: 0, max: 21, whole: true, initial: 6 }),
      pausedRules: F.list('Paused rules', { of: AUTOMATION_RULES }),
      escalateDays: F.number('Escalation', { min: 1, max: 14, whole: true, initial: 2 }),
      dailySummaryEmail: F.flag('Daily summary email'),
      contentApproval: F.flag('Website changes need approval'),
      retentionMonths: F.number('Keep inactive enquiries', { min: 1, max: 120, whole: true }),
    },
    label: () => 'Automation',
  },

  campaigns: {
    areas: ['marketing'],
    fields: {
      name: F.text('Name', { required: true, max: 120 }),
      objective: F.choice('Objective', { required: true, of: ['awareness', 'leads', 'bookings', 'retention', 'partners'] }),
      audience: F.text('Audience', { max: 500 }),
      goal: F.text('Goal', { max: 500 }),
      channels: F.list('Channels', { of: CHANNELS }),
      startDate: F.date('Start date', { required: true }),
      endDate: F.date('End date', { required: true }),
      ownerUid: F.staff('Campaign owner', { area: 'marketing' }),
      status: F.choice('Status', { of: ['planned', 'active', 'completed', 'cancelled'], initial: 'planned' }),
      budgetUsd: F.number('Budget'),
      targetLeads: F.number('Lead target', { max: 100000, whole: true }),
      results: F.text('Results and lessons', { max: 5000, multiline: true }),
    },
    steps: { planned: ['active', 'cancelled'], active: ['completed', 'cancelled'], completed: ['active'], cancelled: ['planned'] },
    startsAs: ['planned'],
    newId: (data) => slugify(data.name),
    duplicate: 'A campaign with this name already exists.',
    guard: ({ next, changes, before }) => {
      ordered(next, 'startDate', 'endDate');
      if (before && changes.status === 'active' && before.status === 'planned' && !next.ownerUid) invalid('ownerUid', 'Give the campaign an owner before starting it.');
    },
    // The id goes into links, so website leads can be counted per campaign.
    derive: ({ id }) => ({ utmCampaign: id }),
    label: (r) => r.name,
  },

  contentItems: {
    areas: ['marketing'],
    // Only wording and pictures are worth keeping, not every status change.
    revisions: ['title', 'brief', 'caption', 'hashtags', 'creative', 'imageUrl', 'linkPath'],
    fields: {
      title: F.text('Title', { required: true, max: 200 }),
      campaignId: F.ref('Campaign', { required: true, collection: 'campaigns' }),
      channel: F.choice('Channel', { required: true, of: CHANNELS }),
      format: F.text('Format', { max: 60 }),
      theme: F.text('Weekly theme', { max: 120 }),
      audience: F.text('Target audience', { max: 300 }),
      callToAction: F.text('Call to action', { max: 200 }),
      reviewerUid: F.staff('Reviewer', { area: 'marketing_lead' }),
      copyUid: F.staff('Copywriter', { area: 'marketing' }),
      visualUid: F.staff('Designer or photographer', { area: 'marketing' }),
      copyDue: F.date('Text due'),
      visualDue: F.date('Photo or video due'),
      dependsOnId: F.ref('Has to follow', { collection: 'contentItems' }),
      scheduledDate: F.date('Publishing date', { required: true }),
      scheduledTime: F.text('Publishing time', { max: 5 }),
      ownerUid: F.staff('Owner', { area: 'marketing' }),
      brief: F.text('Brief', { max: 3000, multiline: true }),
      caption: F.text('Caption or text', { max: 5000, multiline: true }),
      hashtags: F.text('Hashtags', { max: 300 }),
      creative: F.text('Creative requirements', { max: 3000, multiline: true }),
      imageUrl: F.image('Photo'),
      linkPath: F.text('Website page', { max: 300 }),
      status: F.choice('Status', { of: ['draft', 'in_review', 'changes_requested', 'approved', 'published', 'cancelled'], initial: 'draft' }),
      reviewNote: F.text('Reviewer comment', { max: 1000, multiline: true }),
      publishedUrl: F.url('Address of the published post'),
      publishedNote: F.text('Where it was published', { max: 300 }),
      metrics: F.numbers('Results', { keys: METRICS }),
    },
    steps: {
      draft: ['in_review', 'cancelled'],
      in_review: ['approved', 'changes_requested', 'draft'],
      changes_requested: ['in_review', 'cancelled'],
      approved: ['published', 'draft', 'cancelled'],
      published: [],
      cancelled: ['draft'],
    },
    startsAs: ['draft'],
    adjust: ({ before, changes }) => {
      // Approval covers exact wording and pictures, so changing them needs a new approval.
      const edited = before && ['caption', 'hashtags', 'imageUrl', 'linkPath', 'channel'].some((k) => changes[k] !== undefined && changes[k] !== before[k]);
      if (edited && before.status === 'published') refuse('A published item cannot be rewritten. Only its results can be added.');
      if (edited && ['approved', 'in_review'].includes(before.status) && !changes.status) changes.status = 'draft';
      else if (edited && ['approved', 'published'].includes(changes.status)) refuse('Save the new text first, then send it for review again.');
    },
    guard: ({ id, before, next, changes, actor, refs }) => {
      if (before && before.posting && before.posting.state === 'sending' && Date.now() - before.posting.at.toMillis() < 180000) refuse('This item is being posted right now. Try again in a few minutes.');
      if (next.dependsOnId === id) invalid('dependsOnId', 'An item cannot wait for itself.');
      if (changes.status === 'published' && refs.dependsOnId && refs.dependsOnId.status && refs.dependsOnId.status !== 'published') refuse(`"${refs.dependsOnId.title}" has to be published first.`);
      if (next.scheduledTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(next.scheduledTime)) invalid('scheduledTime', 'Use a time such as 18:30.');
      if (next.linkPath && !/^\/(?!\/)[^\s"'<>]*$/.test(next.linkPath)) invalid('linkPath', 'Use a page on this website, starting with /.');
      const moved = before && changes.status && changes.status !== before.status ? changes.status : null;
      if (moved === 'in_review') {
        if (!next.caption) invalid('caption', 'Write the caption before sending it for review.');
        if (!next.ownerUid) invalid('ownerUid', 'Give this item an owner first.');
      }
      if (['approved', 'changes_requested'].includes(moved)) {
        if (!actor.can('marketing_lead')) throw new HttpsError('permission-denied', 'Only a marketing lead can approve or return content.');
        if (moved === 'approved' && [before.submittedBy, next.copyUid].includes(actor.actorUid) && !actor.isAdmin) refuse('Someone else has to approve content you wrote or sent for review.');
        if (moved === 'changes_requested' && !changes.reviewNote) invalid('reviewNote', 'Say what needs to change.');
      }
      if (moved === 'published' && !next.publishedUrl && !(['whatsapp', 'email'].includes(next.channel) && next.publishedNote)) {
        invalid('publishedUrl', 'Add the address of the live post.');
      }
      if (Object.keys(changes.metrics || {}).length && next.status !== 'published') refuse('Results can be added once the item is published.');
    },
    derive: ({ before, changes, actor, refs }) => {
      const moved = before && changes.status && changes.status !== before.status ? changes.status : null;
      const now = FieldValue.serverTimestamp();
      return {
        ...(refs.campaignId ? { campaignName: refs.campaignId.name } : {}),
        ...(moved === 'in_review' ? { submittedBy: actor.actorUid, submittedAt: now, approvedBy: null, approvedAt: null } : {}),
        ...(moved === 'draft' ? { approvedBy: null, approvedAt: null } : {}),
        ...(moved === 'approved' ? { approvedBy: actor.actorUid, approvedAt: now } : {}),
        ...(moved === 'published' ? { publishedBy: actor.actorUid, publishedAt: now } : {}),
        ...(before && changes.metrics ? { metricsBy: actor.actorUid, metricsAt: now } : {}),
      };
    },
    after: ({ id, before, next, actor }) => {
      const moved = before && before.status !== next.status ? next.status : null;
      const link = `#calendar/${id}`;
      if (moved === 'in_review') return [[`review_${id}_${Date.now()}`, { ...(next.reviewerUid ? { uid: next.reviewerUid } : { area: 'marketing_lead' }), except: actor.actorUid, title: `Ready for review: ${next.title}`, link }]];
      if (['approved', 'changes_requested'].includes(moved)) return [[`${moved}_${id}_${Date.now()}`, { uid: next.ownerUid || before.submittedBy, except: actor.actorUid, title: `${moved === 'approved' ? 'Approved' : 'Changes requested'}: ${next.title}`, link }]];
      return assigned({ before, next, actor, fields: { ownerUid: 'owner', copyUid: 'copywriter', visualUid: 'designer', reviewerUid: 'reviewer' }, id, link });
    },
    label: (r) => r.title,
  },
};

const mediaId = (url) => `m_${hash(String(url)).slice(0, 30)}`;
/** The same person always gets the same id, so two simultaneous requests cannot create two customers. */
const customerId = ({ email, phone }) => `c_${hash(email ? `email:${email}` : `phone:${phoneDigits(phone)}`).slice(0, 32)}`;

module.exports = {
  RECORDS, BUILT_IN_PAGES, LEAD_STAGES, LEAD_SOURCES, SUPPLIER_TYPES, CHANNELS, METRICS, CHECKS, FUNCTIONS, AUTOMATION_RULES, isLive, mediaId, verificationChecks, customerId,
};
