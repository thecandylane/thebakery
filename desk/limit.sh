#!/bin/sh
# sh desk/limit.sh <seconds> <command...>: the command and all it started are stopped after that long, so a hung check ends by itself.
exec perl -e 'my $s = shift; my $p = fork; if (!$p) { setpgrp; exec @ARGV; exit 127 } my $late = 0; $SIG{ALRM} = sub { $late = 1; kill "KILL", -$p }; $SIG{$_} = sub { kill "TERM", -$p; exit 130 } for qw(INT TERM HUP); alarm $s; 1 while waitpid($p, 0) != $p; if ($late) { print "stopped after $s s\n"; exit 124 } exit($? & 127 ? 128 + ($? & 127) : $? >> 8)' "$@"
