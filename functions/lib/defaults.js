/** Used until an administrator saves the Automation page. */
const AUTOMATION_DEFAULTS = {
  enabled: true, firstReplyDays: 1, quietLeadDays: 5, quoteFollowUpDays: 3, preTripDays: 14, expiryWarningDays: 30, contentLeadDays: 3,
  reviewRequestEmail: false, salesUid: null, suppliersUid: null, marketingUid: null, managerUid: null,
  runHour: 6, pausedRules: [], escalateDays: 2, dailySummaryEmail: false, contentApproval: false,
  // Empty until the owner decides, with legal advice, how long enquiries are kept.
  retentionMonths: null,
};
module.exports = { AUTOMATION_DEFAULTS };
