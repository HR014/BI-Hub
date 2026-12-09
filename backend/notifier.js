// Demonstration records stay on this PC.
module.exports = {
  async sendRfqNotifications() { return {emailSent:false, demo:true}; },
  async sendOtpEmail() { throw new Error('Use the demo staff login. Email delivery is disabled.'); },
  verifyOtp() { return {verified:false}; }
};
