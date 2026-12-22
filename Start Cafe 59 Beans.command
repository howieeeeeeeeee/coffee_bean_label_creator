#!/bin/zsh
set -eu
cd "${0:A:h}"
if [[ ! -x .venv/bin/python ]]; then
  echo '請先依 README.md 安裝套件。 Follow the setup steps in README.md first.'
  exit 1
fi
url=http://127.0.0.1:5001
if curl -fsS --max-time 2 "$url/" 2>/dev/null | grep -q 'Cafe 59 Beans'; then
  open "$url"
  exit 0
fi
(
  for attempt in {1..20}; do
    sleep 0.4
    if curl -fsS --max-time 2 "$url/" 2>/dev/null | grep -q 'Cafe 59 Beans'; then
      open "$url"
      break
    fi
  done
) &
exec .venv/bin/python app.py
