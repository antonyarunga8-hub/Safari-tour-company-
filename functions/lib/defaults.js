/** Used until an administrator saves the Automation page. */
const AUTOMATION_DEFAULTS = {
  enabled: true, firstReplyDays: 1, quietLeadDays: 5, quoteFollowUpDays: 3, preTripDays: 14, expiryWarningDays: 30, contentLeadDays: 3,
  reviewRequestEmail: false, salesUid: null, suppliersUid: null, marketingUid: null,
};
module.exports = { AUTOMATION_DEFAULTS };
