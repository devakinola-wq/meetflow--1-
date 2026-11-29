// Direct checks of the link-recognition rules (no browser or server needed).
const fs = require('fs'), path = require('path');
const P = new Function(fs.readFileSync(path.join(__dirname, '..', 'src/assets/js/meetflow/platform.js'), 'utf8') + ';return MeetFlowPlatform')();
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n); };
ok(P.detect('https://meet.google.com/abc-defg-hij') === 'google-meet', 'Google Meet');
ok(P.detect('https://us02web.zoom.us/j/123') === 'zoom' && P.detect('https://zoom.us/j/1') === 'zoom', 'Zoom (including subdomains)');
ok(P.detect('https://teams.microsoft.com/l/meetup-join/x') === 'teams', 'Microsoft Teams');
ok(P.detect('https://acme.webex.com/meet/x') === 'other', 'unknown host is Other');
ok(P.detect('https://evil.com/?u=meet.google.com') === 'other' && P.detect('https://meet.google.com.evil.com/x') === 'other', 'look-alike links are not trusted');
ok(P.extractUrl('Join now: https://zoom.us/j/555, thanks') === 'https://zoom.us/j/555', 'link found inside a message');
ok(!P.isValidUrl('not a url') && !P.isValidUrl('ftp://x.com') && !P.isValidUrl('javascript:alert(1)'), 'invalid or unsafe links rejected');
console.log(pass + ' passed, ' + fail + ' failed');
