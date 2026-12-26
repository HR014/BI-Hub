/**
 * Where the shared Lead Tracker.xlsx is.
 * The sheet is shared online, so it is kept outside the software, in a "LEAD TRACKER" folder
 * inside one of the folders above it. backend/data is still used on a PC without that folder.
 * The Hub works from lead_tracker_db.json; this sheet is only read to rebuild a missing database
 * and to compare it in the sales data report.
 */
const fs = require('fs');
const path = require('path');

const NAME = 'Lead Tracker.xlsx';

function leadTrackerFile(startDir = __dirname) {
  for (let dir = startDir; ; dir = path.dirname(dir)) {
    const shared = path.join(dir, 'LEAD TRACKER', NAME);
    if (fs.existsSync(shared)) return shared;
    if (path.dirname(dir) === dir) break;
  }
  return path.join(__dirname, 'data', NAME);
}

module.exports = { leadTrackerFile };
