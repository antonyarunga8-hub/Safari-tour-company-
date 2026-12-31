const { HttpsError } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');
const { ValidationError } = require('./validation');

/** What each role in the signed token opens. Administrators can do everything. */
const ROLES = {
  sales: ['sales'],
  suppliers: ['suppliers'],
  content: ['content'],
  marketing: ['marketing'],
  marketing_lead: ['marketing', 'marketing_lead'],
  operations: ['operations'],
  // Runs every team and approves their work. Access, settings and deletions stay with administrators.
  manager: ['manager', 'sales', 'suppliers', 'content', 'marketing', 'marketing_lead', 'operations'],
};
const AREAS = ['sales', 'suppliers', 'content', 'marketing', 'operations'];

/** Turns validation problems into clear client errors and hides everything unexpected. */
const guarded = (name, handler) => async (request) => {
  try {
    return await handler(request);
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error instanceof ValidationError) {
      throw new HttpsError('invalid-argument', error.message, { field: error.field });
    }
    logger.error(`${name} failed`, error);
    throw new HttpsError('internal', 'Something went wrong on our side. Please try again.');
  }
};

const actorOf = (request) => {
  const token = (request.auth && request.auth.token) || {};
  const isAdmin = token.admin === true;
  const roles = Array.isArray(token.roles) ? token.roles.filter((r) => ROLES[r]) : [];
  return {
    actorUid: request.auth ? request.auth.uid : null,
    actorEmail: token.email || null,
    isAdmin,
    isStaff: isAdmin || roles.length > 0,
    can: (area) => isAdmin || roles.some((role) => ROLES[role].includes(area)),
  };
};

const requireAdmin = (request) => {
  const actor = actorOf(request);
  if (!actor.isAdmin) throw new HttpsError('permission-denied', 'Administrator access is required.');
  return actor;
};

const requireStaff = (request, ...areas) => {
  const actor = actorOf(request);
  if (!actor.isStaff || (areas.length > 0 && !areas.some(actor.can))) {
    throw new HttpsError('permission-denied', 'Your role does not include this.');
  }
  return actor;
};

module.exports = { ROLES, AREAS, guarded, actorOf, requireAdmin, requireStaff };
