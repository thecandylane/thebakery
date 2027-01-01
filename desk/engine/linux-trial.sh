#!/bin/sh
# The Linux wall (server/bwrap.ts), tried in two throwaway containers on this Mac, never on a machine of the owner's: sh desk/engine/linux-trial.sh
# It needs Docker (or colima's), so it runs outside a fence. The checkout goes in read only; each container is gone afterwards.
#   1. Docker's own seccomp, which forbids user namespaces: the wall must refuse and say why (EXPECT=refuse).
#   2. seccomp, AppArmor and the masked /proc off for the container only, as on a plain Linux machine: every door of doors.ts must be shut from inside.
# Both parts always run; it fails at the end if either did.
set -u
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
IMAGE=${IMAGE:-node:24-bookworm-slim}
STEP='set -e; apt-get update -qq >/dev/null && apt-get install -y -qq bubblewrap git >/dev/null; useradd -m tryer; cp -r /src /home/tryer/src; chown -R tryer /home/tryer/src;
  su tryer -c "cd /home/tryer/src && EXPECT=$EXPECT NODE_NO_WARNINGS=1 node --test desk/engine/bwrap.check.ts desk/engine/sign-ins.check.ts desk/engine/plans.check.ts desk/fence-need.check.ts"'
FAILED=''
echo "== 1: user namespaces forbidden"
docker run --rm -e EXPECT=refuse -v "$ROOT:/src:ro" "$IMAGE" sh -c "$STEP" || FAILED="$FAILED 1"
echo "== 2: user namespaces allowed"
docker run --rm -e EXPECT=work --security-opt seccomp=unconfined --security-opt apparmor=unconfined --security-opt systempaths=unconfined -v "$ROOT:/src:ro" "$IMAGE" sh -c "$STEP" || FAILED="$FAILED 2"
[ -z "$FAILED" ] || { echo "== failed part:$FAILED"; exit 1; }
echo "== both parts passed"
