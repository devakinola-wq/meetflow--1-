#!/usr/bin/env bash
# Usage: in the project folder run "npx gulp build:dev", then: cd tests && npm install && ./run-tests.sh
# The browser tests use a stand-in for Supabase, so they need no internet. They do NOT test your real Supabase project.
cd "$(dirname "$0")"
node platform-test.js | tail -1
python3 -m http.server 8765 --directory "../html&css" >/dev/null 2>&1 &
SERVER=$!; sleep 1.5
for t in supa-test supa-pages-test; do printf "%-18s" $t; node $t.js | grep -E "FAIL|passed|CRASH" | tr '\n' ' '; echo; done
kill $SERVER
