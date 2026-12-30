#!/bin/bash
# Uruchamia zbudowaną aplikację na symulatorze iPhone'a i sprawdza główne funkcje.
set -euo pipefail
APP=$1
mkdir -p ios-test
cp scripts/ios-selftest.js "$APP/public/selftest.js"
sed -i '' 's#</body>#<script src="/selftest.js"></script></body>#' "$APP/public/index.html"
[ -f "$APP/PrivacyInfo.xcprivacy" ] && echo "OK manifest prywatności jest w aplikacji" || { echo "FAIL brak PrivacyInfo.xcprivacy"; exit 1; }

UDID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=[x for v in json.load(sys.stdin)['devices'].values() for x in v if x['name'].startswith('iPhone')]
print(([x for x in d if 'Pro Max' in x['name']] or d)[-1]['udid'])")
xcrun simctl boot "$UDID" || true
xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP"
xcrun simctl launch --console-pty "$UDID" com.lucent.finance > app.log 2>&1 &

SEEN=0
for _ in $(seq 240); do
  sleep 1
  while IFS= read -r name; do
    SEEN=$((SEEN + 1)); sleep 1
    xcrun simctl io "$UDID" screenshot "ios-test/$name.png" >/dev/null 2>&1
  done < <(grep -ao 'SELFTEST SHOT [0-9a-z-]*' app.log | awk '{print $3}' | tail -n +$((SEEN + 1)))
  grep -aq 'SELFTEST DONE' app.log && break
done
grep -ao 'SELFTEST \(OK\|FAIL\).*' app.log | sed 's/^SELFTEST //' || true
grep -aq 'SELFTEST DONE' app.log || { echo "FAIL test się nie zakończył"; tail -60 app.log; exit 1; }
! grep -aq 'SELFTEST FAIL' app.log
