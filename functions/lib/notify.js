/** Messages inside the portal. The id names the reason, so a repeat never shows twice. */
const { FieldValue } = require('firebase-admin/firestore');
const logger = require('firebase-functions/logger');
const { ROLES } = require('./access');

const holds = (person, area) => person.active && (person.admin || area === 'general' || (person.roles || []).some((role) => (ROLES[role] || []).includes(area)));

/** Give `uid` for one person, or `area` for everyone on that team. Titles never carry customer details. */
const notify = async (db, reason, { uid = null, area = null, title, link, except = null }) => {
  try {
    let people = uid ? [uid] : [];
    if (!uid && area) people = (await db.collection('staff').where('active', '==', true).get()).docs.filter((d) => holds(d.data(), area)).map((d) => d.id);
    await Promise.all(people.filter((id) => id !== except).map((id) => db.collection('notifications').doc(`${reason}_${id}`.slice(0, 400))
      .create({ uid: id, title, link, readAt: null, createdAt: FieldValue.serverTimestamp() })
      .catch((error) => { if (error.code !== 6) throw error; })));
  } catch (error) {
    // The work itself is already saved; a missed notice must not undo it.
    logger.error('Notification failed', { reason, message: error.message });
  }
};

module.exports = { notify, holds };
