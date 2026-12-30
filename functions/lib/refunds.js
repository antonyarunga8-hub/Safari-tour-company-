/** A cancelled trip with money on it needs a decision by a person. No refund is worked out or promised here. */
const { DAY_MS } = require('./validation');
const { today, addDays } = require('./dates');
const { balance } = require('./money');
const crm = require('./crm');

const askAboutRefund = async (db, bookingId, reference, startDate) => {
  const [payments, refunds] = await Promise.all(['payments', 'refunds'].map(async (name) => (await db.collection(name).where('bookingId', '==', bookingId).get()).docs.map((d) => d.data())));
  const { refundable } = balance(payments, refunds);
  if (!refundable) return;
  const days = startDate ? Math.round((Date.parse(startDate) - Date.parse(today())) / DAY_MS) : null;
  await crm.addTask(db, `refund_${bookingId}`, {
    title: `Decide about a refund: ${reference}`,
    details: `The trip was cancelled${days === null ? '' : `, ${days} days before it starts`}. $${refundable} was received and not returned. The website promises free cancellation up to 30 days before the start. Open the booking and ask for a refund, or write down why there is none.`,
    area: 'sales', type: 'refund', priority: 'high', dueDate: addDays(today(), 1), relatedType: 'bookings', relatedId: bookingId,
  });
};
module.exports = { askAboutRefund };
