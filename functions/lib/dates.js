const { DAY_MS } = require('./validation');

// The business runs on Nairobi time, which has no daylight saving.
const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000;
const today = (now = Date.now()) => new Date(now + NAIROBI_OFFSET_MS).toISOString().slice(0, 10);
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
/** Milliseconds for an hour of a Nairobi day, and the hour it is there now. */
const instant = (date, hour) => Date.parse(`${date}T00:00:00Z`) + hour * 3600000 - NAIROBI_OFFSET_MS;
const hourNow = (now = Date.now()) => new Date(now + NAIROBI_OFFSET_MS).getUTCHours();

module.exports = { today, addDays, instant, hourNow };
