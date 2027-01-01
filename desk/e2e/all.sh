#!/bin/sh
# The end-to-end scripts on the test engine: sh .../desk/e2e/all.sh <folder for the logs>, from the folder that holds the test project toy/. MOST at a time (4), behind whatever the owner is doing, and the heavy ones one by one.
E=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"; D=$(cd "$1" && pwd); L=$D/exit.log; : > "$L"
export NODE_NO_WARNINGS=1 D L
GL="BROWSER_ARGS='--enable-unsafe-swiftshader --use-angle=swiftshader'"   # a browser without a window draws 3D only with these
# reads lines of a name and a command, and runs so many of them at once
run() { nice -n 10 xargs -L 1 -P "$1" sh -c 'n=$1; shift; "$@" > "$D/$n.log" 2>&1; echo "$n $?" >> "$L"' one; }
{
  for t in chat bar term ask kinds queue subs projects tickets calendar; do echo "$t node '$E/$t.e2e.ts'"; done
  echo "frames node '$E/frames.mjs'"   # the app itself, with no window
} | run "${MOST:-4}"
{
  echo "upload node '$E/upload.e2e.ts' '$D' 47966"   # a desk of its own
  echo "sidebar node '$E/browser.mjs' '$E/sidebar.mjs' '$D' 47932"
  echo "find node '$E/browser.mjs' '$E/find.mjs' '$D' 47933"
  echo "older node '$E/browser.mjs' '$E/older.mjs' '$D' 47962"
  echo "drag node '$E/browser.mjs' '$E/drag.mjs' '$D' 47934"
  echo "farfiles-page node '$E/browser.mjs' '$E/farfiles.mjs' '$D' 47935"
  echo "lab node '$E/browser.mjs' '$E/lab.mjs' '$D' 47939"   # its desk is played; the real one, with Docker, is lab.e2e.ts: run by hand
  echo "narrow node '$E/browser.mjs' '$E/narrow.mjs' '$D' 47936"
  echo "center node '$E/browser.mjs' '$E/center.mjs' '$D' 47937"
  echo "phone-door node '$E/browser.mjs' '$E/phone-door.mjs' '$D' 47960"
  echo "phone-doors env BROWSER_ARGS=--ignore-certificate-errors node '$E/browser.mjs' '$E/phone-doors.mjs' '$D' 47953"   # one phone, two doors
  echo "phone-tile node '$E/browser.mjs' '$E/phone-tile.mjs' '$D' 47959"
  echo "toolkit-page node '$E/browser.mjs' '$E/toolkit.mjs' '$D' 47938"
  echo "tiles node '$E/browser.mjs' '$E/tiles.mjs' '$D' 47941"
  echo "crew node '$E/browser.mjs' '$E/crew.mjs' '$D' 47942"
  echo "answered-page node '$E/browser.mjs' '$E/answered.mjs' '$D' 47961"
  echo "baker-lives env DESK_AT=48640 node '$E/browser.mjs' '$E/baker-lives.mjs' '$D' 48641"
  echo "pics node '$E/browser.mjs' '$E/pics.mjs' '$D' 47940"   # and 47939, its pictures
  echo "docs node '$E/browser.mjs' '$E/docs.mjs' '$D' 47981"   # and 47980, a desk of its own
  echo "docs-pane node '$E/browser.mjs' '$E/docs-pane.mjs' '$D' 47982"
  echo "sheets env DESK_AT=47984 node '$E/browser.mjs' '$E/sheets.mjs' '$D' 47985"   # each a desk of its own
  echo "sheets-more env DESK_AT=47986 node '$E/browser.mjs' '$E/sheets-more.mjs' '$D' 47987"
  echo "sheets-pane env DESK_AT=47988 node '$E/browser.mjs' '$E/sheets-pane.mjs' '$D' 47989"
  echo "phone-sheets node '$E/browser.mjs' '$E/phone-sheets.mjs' '$D' 47983"
  echo "data env DESK_AT=47990 node '$E/browser.mjs' '$E/data.mjs' '$D' 47991"
  echo "data-look env DESK_AT=47995 node '$E/browser.mjs' '$E/data-look.mjs' '$D' 47996"   # every menu and mistake of it, a picture each
  echo "data-pane env DESK_AT=47992 node '$E/browser.mjs' '$E/data-pane.mjs' '$D' 47993"
  echo "phone-data node '$E/browser.mjs' '$E/phone-data.mjs' '$D' 47994"
  echo "board env PART=1 DESK_AT=48010 node '$E/browser.mjs' '$E/board.mjs' '$D' 48110"   # by hand
  echo "board-chats env PART=2 DESK_AT=48011 node '$E/browser.mjs' '$E/board.mjs' '$D' 48111"   # chats, files, a board that tries things
  echo "board-pane env DESK_AT=48012 node '$E/browser.mjs' '$E/board-pane.mjs' '$D' 48112"
  echo "phone-board node '$E/browser.mjs' '$E/phone-board.mjs' '$D' 48113"
  echo "slides env PART=1 DESK_AT=48021 node '$E/browser.mjs' '$E/slides.mjs' '$D' 48121"   # by hand
  echo "slides-talk env PART=2 DESK_AT=48022 node '$E/browser.mjs' '$E/slides.mjs' '$D' 48122"   # a chat, the talk, files, a deck that tries things
  echo "slides-pane env DESK_AT=48023 node '$E/browser.mjs' '$E/slides-pane.mjs' '$D' 48123"
  echo "phone-slides node '$E/browser.mjs' '$E/phone-slides.mjs' '$D' 48124"
  echo "model env PART=1 DESK_AT=48031 $GL node '$E/browser.mjs' '$E/model.mjs' '$D' 48131"   # by hand
  echo "model-chats env PART=2 DESK_AT=48032 $GL node '$E/browser.mjs' '$E/model.mjs' '$D' 48132"   # a chat, files
  echo "model-files env PART=3 DESK_AT=48034 $GL node '$E/browser.mjs' '$E/model.mjs' '$D' 48134"   # files that try things, many holes, two windows
  echo "model-nogl env NOGL=1 DESK_AT=48035 node '$E/browser.mjs' '$E/model.mjs' '$D' 48135"   # a browser that cannot draw it
  echo "model-pane env DESK_AT=48033 $GL node '$E/browser.mjs' '$E/model-pane.mjs' '$D' 48133"
  echo "phone-model env $GL node '$E/browser.mjs' '$E/phone-model.mjs' '$D' 48136"
  echo "design env PART=1 DESK_AT=48040 node '$E/browser.mjs' '$E/design.mjs' '$D' 48140"   # by hand
  echo "design-chats env PART=2 DESK_AT=48041 node '$E/browser.mjs' '$E/design.mjs' '$D' 48141"   # a chat, files, a design that tries things
  echo "design-pane env DESK_AT=48042 node '$E/browser.mjs' '$E/design-pane.mjs' '$D' 48142"
  echo "papers-agent env $GL node '$E/browser.mjs' '$E/papers-agent.mjs' '$D' 48071"
  echo "design-code node '$E/browser.mjs' '$E/design-code.mjs' '$D' 48143"   # the picture beside the page made of its code
  echo "phone-design node '$E/browser.mjs' '$E/phone-design.mjs' '$D' 48144"
  echo "notes sh '$E/notes.sh' '$D'"   # its two parts and the phone's at once, on 47965 to 47967
  echo "pics-pane node '$E/browser.mjs' '$E/pics-pane.mjs' '$D' 48553"   # and 48551 and 48552, a desk of its own and what stands in front of it
  echo "side env PART=1 DESK_AT=48561 node '$E/browser.mjs' '$E/side.mjs' '$D' 48563"   # the side of a space, over a terminal
  echo "side-alone env PART=2 DESK_AT=48571 node '$E/browser.mjs' '$E/side.mjs' '$D' 48573"   # beside a chat alone, in a small window, empty, in the project window
  echo "pic-tools env DESK_AT=48581 node '$E/browser.mjs' '$E/pic-tools.mjs' '$D' 48583"   # the controls of a picture, and the one button of each side
  echo "test-machine env DESK_AT=48591 node '$E/browser.mjs' '$E/test-machine.mjs' '$D' 48593"   # its page; the machine itself is desk/test-machine/trial.sh, by hand
  echo "phone-pics node '$E/browser.mjs' '$E/phone-pics.mjs' '$D' 48554"
  echo "media node '$E/browser.mjs' '$E/media.mjs' '$D' 47968"   # and 47969, its files
  echo "jobs node '$E/browser.mjs' '$E/jobs.mjs' '$D' 47945"   # a desk of its own, on 47946
  echo "turns node '$E/browser.mjs' '$E/turns.mjs' '$D' 47947"
  echo "trash-page node '$E/browser.mjs' '$E/trash.mjs' '$D' 47948"
  echo "launch node '$E/browser.mjs' '$E/launch.mjs' '$D' 47958"
  echo "phone node '$E/browser.mjs' '$E/phone.mjs' '$D' 47952"
  echo "phone-asleep node '$E/browser.mjs' '$E/phone-asleep.mjs' '$D' 47973"   # about three minutes: the waits are the phone's own
  echo "phone-term node '$E/browser.mjs' '$E/phone-term.mjs' '$D' 47971"   # real shells of its own, in a made-up space
  echo "phone-parts node '$E/browser.mjs' '$E/phone-parts.mjs' '$D' 47972"   # a page server of its own; what is loaded only when it is needed
  echo "phone-long node '$E/browser.mjs' '$E/phone-long.mjs' '$D' 47926"
  echo "sofar node '$E/browser.mjs' '$E/sofar.mjs' '$D' 47927"   # how long it thinks and compacts, on both pages
  echo "widgets node '$E/browser.mjs' '$E/widgets.mjs' '$D' 47949"
  echo "fans-press env DESK=http://127.0.0.1:47913/ node '$E/browser.mjs' '$E/fans-press.mjs' '$D' 47950"
  echo "awake-theirs env DESK=http://127.0.0.1:47913/ node '$E/browser.mjs' '$E/awake-theirs.mjs' '$D' 47951"
  echo "heavy node '$E/browser.mjs' '$E/heavy.mjs' '$D'"   # it measures time
  echo "power node '$E/browser.mjs' '$E/power.mjs' '$D' 47938"   # it measures time
  echo "route node '$E/route.probe.ts'"   # alone: for a moment it changes the models every new agent is offered
  echo "baker node '$E/baker.e2e.ts'"   # no other desk page may be open: its calls run in the newest one
  echo "password node '$E/password.e2e.ts'"   # an engine and a desk of its own
  echo "phone-engine env BROWSER_ARGS=--ignore-certificate-errors node '$E/browser.mjs' '$E/phone-engine.mjs' '$D' 47954"   # two engines and two desks of its own; one real Claude chat
  echo "machines node '$E/machines.e2e.ts'"   # two engines and a desk of its own
  echo "retire node '$E/retire.e2e.ts'"   # two engines and a desk of its own; toy programs
  echo "elsewhere node '$E/elsewhere.e2e.ts'"   # an engine and the mini's server of its own; a toy program
  echo "at-mac node '$E/at-mac.e2e.ts'"   # an engine with the plugin and the mini's server of its own
  echo "outputs node '$E/outputs.e2e.ts'"   # two engines and a desk of its own; a toy program
  echo "jobtool node '$E/jobtool.e2e.ts'"   # an engine and a desk of its own; a toy program
  echo "test-machine-live node '$E/test-machine.e2e.ts'"   # an engine with the plugin and a desk of its own; toys for Lima, Seatbelt and ssh
  echo "compactat node '$E/compactat.e2e.ts'"   # an engine with the plugin and a desk of its own; toy programs named like Claude, Codex and Oh My Pi
  echo "handover node '$E/handover.e2e.ts'"   # an engine and a desk of its own; two toy programs.REAL=1 by hand: Claude takes the chat over. past-keeps.e2e.ts, by hand after an update of Paseo: does it still keep every step
  echo "farfiles node '$E/farfiles.e2e.ts'"   # two engines and a desk of its own; no agent
  echo "services node '$E/services.e2e.ts'"   # two engines and a desk of its own; no agent, and no container engine is asked
  echo "toolkit node '$E/toolkit.e2e.ts'"   # two engines and a desk of its own; no agent
  echo "widgets-live node '$E/widgets.e2e.ts'"   # two engines, a desk and a browser of its own; three agents
  echo "farterm node '$E/farterm.e2e.ts'"   # two engines, a desk and a browser of its own; it stops and starts the first engine
  echo "fence node '$E/fence.e2e.ts'"   # two engines and a desk of its own; no agent
  echo "place node '$E/place.e2e.ts'"   # an engine with the plugin and a desk of its own; a toy program
  echo "farsend node '$E/farsend.e2e.ts'"   # two engines; a file carried to the other one
  echo "farpics node '$E/farpics.e2e.ts'"   # two engines and a desk of its own; an agent on each, nothing sent
  echo "farturns node '$E/farturns.e2e.ts'"   # two engines; no agent, no desk
  echo "older-engine node '$E/older.e2e.ts'"   # an engine, a desk and a browser of its own; a toy program
  echo "shellturn node '$E/shellturn.e2e.ts'"   # an engine and a desk of its own; one real turn
  echo "count node '$E/count.e2e.ts'"   # an engine and a desk of its own; three real turns
  echo "answered node '$E/answered.e2e.ts'"   # an engine and a desk of its own; real turns, and a stand-in for Codex
  echo "trash node '$E/trash.e2e.ts'"   # an engine and a desk of its own; no agent
  echo "mute node '$E/mute.e2e.ts'"   # three engines and a desk of its own; it measures time
  echo "control node '$E/control.e2e.ts'"   # a desk of its own; its deploy runs every check
} | run 1
sort "$L"
