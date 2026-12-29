/**
 * Definitions of every operating record: who may change it, what is valid, and which
 * steps are allowed. saveRecord in operations.js applies them inside one transaction.
 *
 *   areas      roles that may write (any of them)
 *   fields     what a client may send
 *   steps      allowed status changes
 *   guard      checks on the merged record: ({ before, next, changes, actor, creating })
 *   derive     extra fields set by the server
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

const LEAD_STAGES = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost'];
const LEAD_SOURCES = ['website_inquiry', 'website_booking', 'whatsapp', 'phone', 'email', 'referral', 'social', 'walk_in', 'agent', 'other'];
const SUPPLIER_TYPES = ['accommodation', 'guide', 'transport', 'activity', 'other'];
const CHANNELS = ['instagram', 'facebook', 'tiktok', 'youtube', 'x', 'whatsapp', 'email', 'website'];
const METRICS = ['reach', 'impressions', 'engagements', 'clicks', 'spendUsd'];
const CHECKS = ['registration', 'licence', 'insurance', 'references', 'siteVisit', 'agreement', 'ratesAgreed'];
/** Pages whose files ship with the site. Their text can be changed but not removed. */
const BUILT_IN_PAGES = ['home', 'packages', 'destinations', 'gallery', 'reviews', 'about', 'contact', 'partners', 'privacy', 'terms'];

const verificationChecks = (type) => ['registration', 'licence', 'insurance', 'references', ...(type === 'accommodation' ? ['siteVisit'] : [])];

const publishing = {
  draft: ['published'],
  published: ['draft'],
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
    label: (r) => (r.bookingId || r.inquiryId ? null : r.source),
  },

  tasks: {
    areas: (data) => (data.area === 'general' ? [] : [data.area]),
    fields: {
      title: F.text('Title', { required: true, max: 200 }),
      details: F.text('Details', { max: 3000, multiline: true }),
      area: F.choice('Team', { required: true, of: ['general', 'sales', 'suppliers', 'content', 'marketing'] }),
      priority: F.choice('Priority', { of: ['low', 'normal', 'high'], initial: 'normal' }),
      status: F.choice('Status', { of: ['open', 'in_progress', 'done', 'cancelled'], initial: 'open' }),
      dueDate: F.date('Due date'),
      assigneeUid: F.staff('Assigned to', { area: (next) => next.area }),
      relatedType: F.choice('Related record', { of: ['customers', 'leads', 'bookings', 'conversations', 'suppliers', 'campaigns', 'contentItems'] }),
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
    },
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
    },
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
        for (const [field, label] of [['licenceExpiry', 'licence'], ['insuranceExpiry', 'insurance']]) {
          if (!next[field]) invalid(field, `Enter the ${label} expiry date first.`);
          if (next[field] < today()) invalid(field, `The ${label} has expired.`);
        }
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
    label: (r) => r.name,
  },

  bookingServices: {
    areas: ['sales', 'suppliers'],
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
      // A person or vehicle can only be in one place; lodges and activities can host several groups.
      if (next.status === 'confirmed' && ['guide', 'transport'].includes(refs.supplierId.type)) {
        const clash = siblings.find((s) => s.status === 'confirmed' && s.startDate <= next.endDate && s.endDate >= next.startDate);
        if (clash) refuse(`${refs.supplierId.name} is already confirmed from ${clash.startDate} to ${clash.endDate}.`);
      }
    },
    siblings: (next) => ['supplierId', next.supplierId],
    derive: ({ refs }) => ({ supplierName: refs.supplierId.name, supplierType: refs.supplierId.type, bookingReference: refs.bookingId.reference || null }),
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
      seoTitle: F.text('Search title', { max: 70 }),
      seoDescription: F.text('Search description', { max: 170 }),
      order: F.number('Position', { max: 1000, initial: 0 }),
      status: F.choice('Status', { of: ['draft', 'published'], initial: 'draft' }),
    },
    steps: publishing,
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
      seoTitle: F.text('Search title', { max: 70 }),
      seoDescription: F.text('Search description', { max: 170 }),
      showInFooter: F.flag('Link in the footer'),
      status: F.choice('Status', { of: ['draft', 'published'], initial: 'draft' }),
    },
    steps: publishing,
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
      x: F.url('X'),
      tiktok: F.url('TikTok'),
      youtube: F.url('YouTube'),
      announcement: F.text('Announcement', { max: 200 }),
    },
    label: () => 'Contact details',
  },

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
    fields: {
      title: F.text('Title', { required: true, max: 200 }),
      campaignId: F.ref('Campaign', { required: true, collection: 'campaigns' }),
      channel: F.choice('Channel', { required: true, of: CHANNELS }),
      format: F.text('Format', { max: 60 }),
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
    guard: ({ before, next, changes, actor }) => {
      if (next.scheduledTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(next.scheduledTime)) invalid('scheduledTime', 'Use a time such as 18:30.');
      if (next.linkPath && !/^\/(?!\/)[^\s"'<>]*$/.test(next.linkPath)) invalid('linkPath', 'Use a page on this website, starting with /.');
      const moved = before && changes.status && changes.status !== before.status ? changes.status : null;
      if (moved === 'in_review') {
        if (!next.caption) invalid('caption', 'Write the caption before sending it for review.');
        if (!next.ownerUid) invalid('ownerUid', 'Give this item an owner first.');
      }
      if (['approved', 'changes_requested'].includes(moved)) {
        if (!actor.can('marketing_lead')) throw new HttpsError('permission-denied', 'Only a marketing lead can approve or return content.');
        if (moved === 'approved' && before.submittedBy === actor.actorUid && !actor.isAdmin) refuse('Someone else has to approve content you sent for review.');
        if (moved === 'changes_requested' && !changes.reviewNote) invalid('reviewNote', 'Say what needs to change.');
      }
      if (moved === 'published' && !next.publishedUrl && !(['whatsapp', 'email'].includes(next.channel) && next.publishedNote)) {
        invalid('publishedUrl', 'Add the address of the live post. This portal does not post to social networks itself.');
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
    label: (r) => r.title,
  },
};

/** The same person always gets the same id, so two simultaneous requests cannot create two customers. */
const customerId = ({ email, phone }) => `c_${hash(email ? `email:${email}` : `phone:${phoneDigits(phone)}`).slice(0, 32)}`;

module.exports = {
  RECORDS, BUILT_IN_PAGES, LEAD_STAGES, LEAD_SOURCES, SUPPLIER_TYPES, CHANNELS, METRICS, CHECKS, verificationChecks, customerId,
};
