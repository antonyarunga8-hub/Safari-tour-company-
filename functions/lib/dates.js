const { DAY_MS } = require('./validation');

// The business runs on Nairobi time, which has no daylight saving.
const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000;
const today = (now = Date.now()) => new Date(now + NAIROBI_OFFSET_MS).toISOString().slice(0, 10);
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

module.exports = { today, addDays };
