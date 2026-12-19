#!/usr/bin/env bash
set -euo pipefail
here="$(cd -- "$(dirname -- "$0")" && pwd)"
root="${HERALD_RATTLE_HOME:-$HOME/.local/share/herald-rattle}"
mkdir -p "$root/bin"
printf '#!/usr/bin/env bash\nexec bash %q "$@"\n' "$here/agent.sh" > "$root/bin/herald-rattle"
chmod 0755 "$root/bin/herald-rattle"
printf 'Installed in workspace-local tool prefix: %s\n' "$root/bin/herald-rattle"
