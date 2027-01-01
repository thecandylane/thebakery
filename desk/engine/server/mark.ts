// Who made it: one small command that stands in front of docker, docker-compose, container, limactl and colima in `bakery-fence/outside`, the folder on a chat's PATH. made.ts reads what it notes, and clears up by it.
// All goes through unchanged. For what creates something it adds the label bakery.chat=<the chat> (containers, volumes, networks) or puts one small file into bakery-fence/made: a machine, a compose project, and an image or
// a volume by its name, each with `was`: it was there before, so the chat only used it. A built image gets no label, since each image made from it and each container of it would inherit that: docker writes its id into a file there (--iidfile).
// No chat (PASEO_AGENT_ID), BAKERY_KEEP=1 in front, an engine on another machine or one of another user: nothing is noted. A fenced chat never gets here: it cannot read this folder, nor reach an engine.
// ponytail: a login shell that puts Homebrew first, a program that talks to the socket itself, and buildx bake go past it. What they make is listed after a while and never removed.
import { accessSync, chmodSync, constants, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const TOOLS = ['docker', 'docker-compose', 'container', 'limactl', 'colima'];
export const madeDir = (home: string) => join(home, 'bakery-fence', 'made');
export const MARK = String.raw`#!/usr/bin/perl
# The Bakery's note of what a chat makes (mark.ts), in front of docker, container, limactl and colima.
use strict; use Cwd (); use POSIX ();
my ($at, $me) = $0 =~ m{^(.*)/([^/]+)$} or die "$0: no folder\n";
my $self = Cwd::realpath($at); my $chat = $ENV{PASEO_AGENT_ID} // '';
# The next one on the PATH that is none of these, or else one before it.
sub ours { open(my $f, '<', $_[0]) or return 0; read($f, my $s, 200); return $s =~ /\A[^\n]*\n# The Bakery's note of what a chat makes/ }
sub find { my ($n, $before, $past) = @_; for my $d (split /:/, $ENV{PATH} // '') { my $f = "$d/$n"; if ($d ne '' && (Cwd::realpath($d) // '') eq $self) { $past = 1; next } next if $d eq '' || !-x $f || -d $f || ours($f); return $f if $past; $before //= $f } return $before }
my $real = find($me); if (!$real) { print STDERR "$me: command not found\n"; exit 127 }
my @a = @ARGV; my $kid;
if ($chat =~ /^[\w-]{8,64}$/ && ($ENV{BAKERY_KEEP} // '') ne '1' && !$ENV{BAKERY_MADE}) {
  # Whatever goes wrong here, the command itself runs, as it was typed.
  eval { local $SIG{ALRM} = sub { kill 'KILL', $kid if $kid; die "late\n" }; alarm 15; note(); alarm 0; 1 } or do { alarm 0; @a = @ARGV };
  $ENV{BAKERY_MADE} = 1 if $me eq 'colima';   # it starts limactl itself
}
exec { $real } $me, @a; print STDERR "$me: $!\n"; exit 126;

# Never the chat's own input: what it pipes in is for the command.
sub ask { my ($all, @c) = @_; $kid = open(my $h, '-|') // die; if (!$kid) { open STDIN, '<', '/dev/null'; open STDERR, $all ? '>&STDOUT' : '>/dev/null'; exec { $c[0] } @c; POSIX::_exit(127) } local $/; my $o = <$h> // ''; close $h; $kid = 0; return ($? == 0, $o) }
# anew: the command makes the thing new, so an older note of this chat's counts from now.
sub put {
  my ($tool, $on, $kind, $name, $was, $anew) = @_; require JSON::PP; require Digest::SHA; require Time::HiRes;
  my $f = "$self/../made/" . Digest::SHA::sha1_hex(join "\0", $chat, $tool, $on, $kind, $name) . '.json';
  if (-e $f) { return unless $anew; open(my $h, '<', $f) or return; local $/; $was = JSON::PP::decode_json(<$h>)->{was} }
  open(my $h, '>', "$f.$$") or return; print $h JSON::PP::encode_json({ at => int(1000 * Time::HiRes::time()), chat => $chat, tool => $tool, on => $on, kind => $kind, name => $name, was => $was ? 1 : 0 }); close $h; rename "$f.$$", $f;
}
# The words after which a value follows, or, the other way round, the few that take none: the position of the first word that is no option.
sub past { my ($i, $takes, @w) = @_; while ($i < @w && $w[$i] =~ /^-/) { $i += $takes->($w[$i]) ? 2 : 1 } return $i }
sub value { my ($long, $short, @w) = @_; my @v; for my $i (0 .. $#w) { last if $w[$i] eq '--'; if ($w[$i] eq $long || $w[$i] eq $short) { push @v, $w[$i + 1] // '' } elsif ($w[$i] =~ /^\Q$long\E=(.*)/s || ($short ne '' && $w[$i] =~ /^\Q$short\E=?(.+)/s)) { push @v, $1 } } return @v }

sub note { return $me eq 'limactl' ? lima() : $me eq 'colima' ? colima() : box() }
sub lima {
  my $flag = qr/^(?:-h|-y|--(?:help|yes|tty|debug|list-(?:drivers|templates)|mount-(?:inotify|none|writable)|nested-virt|plain|rosetta|video|foreground|progress|start))$|=/;
  my $takes = sub { $_[0] !~ $flag }; my $i = past(0, $takes, @a); my $sub = $a[$i] // ''; return unless $sub =~ /^(?:create|start|clone)$/;
  my @w = @a[$i + 1 .. $#a]; my @pos; for (my $j = 0; ($j = past($j, $takes, @w)) < @w; $j++) { push @pos, $w[$j] }
  my ($n) = value('--name', '', @w); $n = $sub eq 'clone' ? $pos[1] : $pos[0] unless defined $n && $n ne ''; $n = 'default' unless defined $n && $n ne '';
  if ($n =~ m{[/:]|\.ya?ml$}) { $n =~ s{^.*[/:]}{}; $n =~ s/\.ya?ml$// }
  my $on = $ENV{LIMA_HOME} || "$ENV{HOME}/.lima"; put('lima', Cwd::realpath($on) // $on, 'machine', $n, -d "$on/$n") if $n =~ /^[\w.-]+$/;
}
sub colima {
  my $flag = qr/^(?:-[hefkszv]|--(?:help|activate|binfmt|edit|force-disk-image|foreground|kubernetes|mount-inotify|nested-virtualization|network-address|network-host-addresses|network-preferred-route|save-config|ssh-agent|ssh-config|template|vz-rosetta|verbose|very-verbose))$|=/;
  my $takes = sub { $_[0] !~ $flag }; my $i = past(0, $takes, @a); return unless ($a[$i] // '') eq 'start'; my @w = @a[$i + 1 .. $#a];
  my ($n) = value('--profile', '-p', @a); $n = $w[past(0, $takes, @w)] unless defined $n; $n = $ENV{COLIMA_PROFILE} unless defined $n && $n ne ''; $n = 'default' unless defined $n && $n ne '' && $n ne 'colima'; $n =~ s/^colima-//;
  my ($on) = grep { defined $_ && -d $_ } $ENV{COLIMA_HOME}, "$ENV{HOME}/.colima", $ENV{XDG_CONFIG_HOME} ? "$ENV{XDG_CONFIG_HOME}/colima" : undef; $on //= $ENV{XDG_CONFIG_HOME} ? "$ENV{XDG_CONFIG_HOME}/colima" : "$ENV{HOME}/.colima";
  put('colima', Cwd::realpath($on) // $on, 'machine', $n, -d "$on/$n") if $n =~ /^[\w.-]+$/;
}

sub box {
  my $apple = $me eq 'container'; my $tool = $apple ? 'container' : 'docker'; my $docker = $me eq 'docker-compose' ? find('docker') // return : $real;
  my $i = $me eq 'docker-compose' ? 0 : past(0, sub { $_[0] =~ /^(?:-[cHl]|--(?:config|context|host|log-level|tlscacert|tlscert|tlskey))$/ }, @a); my @g = @a[0 .. $i - 1];
  my ($c, $s) = ($a[$i] // '', $a[$i + 1] // ''); my ($do, $n) = ('', $i + 1);
  if ($me eq 'docker-compose') { ($do, $n) = ('compose', 0) } elsif ($c =~ /^(?:run|create|pull|build|compose)$/) { $do = $c }
  elsif ("$c $s" =~ /^(?:container (?:run|create)|image (?:pull|build)|builder build|buildx (?:build|b)|(?:volume|network) create)$/) { $n = $i + 2; $do = $c =~ /^(?:volume|network)$/ ? 'label' : $s eq 'b' ? 'build' : $s }
  return if $do eq '' || ($apple && $do eq 'compose') || grep { $_ eq '--help' } @a[$n .. $#a];
  my $on = '';
  if (!$apple) {
    my ($h) = value('--host', '-H', @g); if (!defined $h) { my ($ok, $o) = ask(0, $docker, @g, 'context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'); return unless $ok; ($h) = $o =~ /^(\S+)/ }
    return unless ($h // '') =~ m{^unix://(.+)$}; $on = Cwd::realpath($1); return unless $on && -S $on && (stat _)[4] == $>;
  }
  # Was it there? Only "no such" is a no: an engine that does not answer says nothing.
  my $is = sub { my ($kind, $x) = @_; my ($ok, $o) = ask(1, $docker, @g, $kind, 'inspect', $x); return 1 if $ok && !($apple && $o =~ /^\s*\[\s*\]\s*$/); return $apple || $o =~ /no such|not found/i ? 0 : undef };
  my $see = sub { my ($kind, $x, $anew) = @_; return unless $x =~ /^[\w][\w.\/:-]*$/; my $was = $is->($kind, $x); put($tool, $on, $kind, $x, $was, $anew) if defined $was };
  my @w = @a[$n .. $#a];
  if ($do eq 'label') { splice @a, $n, 0, '--label', "bakery.chat=$chat" }
  elsif ($do eq 'pull') { my $x = $w[past(0, sub { $_[0] =~ /^(?:-a|--(?:platform|arch|os|scheme|progress|max-concurrent-downloads))$/ && ($apple || $_[0] ne '-a') }, @w)]; $see->('image', $x, 1) if defined $x }
  elsif ($do eq 'build') {
    $see->('image', $_, 1) for value('--tag', '-t', @w);
    splice @a, $n, 0, '--iidfile', "$self/../made/$chat." . time . ".$$.iid" unless $apple || grep { /^--iidfile/ } @w;
  }
  elsif ($do eq 'compose') { compose($docker, $on, \@g, $n, $see) }
  else {   # run, create: what mounts a volume by name makes it
    splice @a, $n, 0, '--label', "bakery.chat=$chat"; my $i = 0; my $vol = sub { $see->('volume', $1) if ($_[0] // '') =~ /^([A-Za-z0-9][\w.-]+):/ };
    for (; $i < @w && $w[$i] =~ /^-/; $i++) {
      my $o = $w[$i]; if ($o eq '--') { $i++; last }
      if ($o =~ /^--/) {
        next if $o =~ /^--(?:detach|disable-content-trust|init|interactive|no-healthcheck|oom-kill-disable|privileged|publish-all|quiet|read-only|rm|remove|sig-proxy|tty|use-api-socket|rosetta|ssh|no-dns|virtualization|debug)$/;
        my ($k, $v) = $o =~ /^([^=]+)=(.*)$/s ? ($1, $2) : ($o, $w[++$i]); $vol->($v) if $k eq '--volume'; $see->('volume', $1) if $k eq '--mount' && ($v // '') !~ /type=(?:bind|tmpfs|image|cluster|npipe)/ && ($v // '') =~ /(?:^|,)(?:source|src)=([A-Za-z0-9][\w.-]+)(?:,|$)/;
      } else {
        my $r = substr $o, 1; $r =~ s/^[ditPq]+//; next if $r eq ''; my $k = substr $r, 0, 1; my $v = substr $r, 1; $v = $w[++$i] if $v eq ''; $v =~ s/^=// if defined $v; $vol->($v) if $k eq 'v';
      }
    }
    $see->('image', $w[$i]) if defined $w[$i];
  }
}
sub compose {
  my ($docker, $on, $g, $n, $see) = @_; my $i = past($n, sub { $_[0] =~ /^(?:-[fp]|--(?:file|project-name|profile|project-directory|env-file|ansi|parallel|progress|workdir))$/ }, @a);
  my $sub = $a[$i] // ''; return unless $sub =~ /^(?:up|create|run|pull|build|watch)$/; my @o = grep { $_ ne '--dry-run' } @a[0 .. $i - 1]; return if @o != $i;
  my ($ok, $o) = ask(0, $real, @o, 'config', '--format', 'json'); return unless $ok; require JSON::PP; my $c = JSON::PP->new->utf8->decode($o); my $p = $c->{name} // ''; return unless $p =~ /^[\w-]+$/;
  # What is there of that project already: then somebody else began it.
  my $was = 0; for (['ps', '-aq'], ['volume', 'ls', '-q'], ['network', 'ls', '-q']) { my ($ok, $o) = ask(0, $docker, @$g, @$_, '--filter', "label=com.docker.compose.project=$p"); return unless $ok; $was = 1 if $o =~ /\S/ }
  my $anew = $sub eq 'pull' || $sub eq 'build' || grep { $_ eq '--build' } @a;
  for my $k (sort keys %{ $c->{services} // {} }) { $see->('image', $c->{services}{$k}{image} // "$p-$k", $anew) }
  put('docker', $on, 'project', $p, $was) unless $sub eq 'pull' || $sub eq 'build';
}
`;

// It stands only before what is installed: a script that asks whether there is a docker gets the true answer.
const USUAL = () => [process.env.PATH ?? '', join(homedir(), '.local/bin'), join(homedir(), '.orbstack/bin'), '/opt/homebrew/bin', '/usr/local/bin'].join(':');
export function putMark(home: string, path = USUAL()): void {
  const dir = join(home, 'bakery-fence', 'outside'), at = path.split(':').filter((d) => d && !d.endsWith('/bakery-fence/outside'));
  for (const d of [dir, madeDir(home)]) mkdirSync(d, { recursive: true, mode: 0o700 });
  for (const n of TOOLS) {
    const f = join(dir, n), there = at.some((d) => { try { accessSync(join(d, n), constants.X_OK); return true; } catch { return false; } });
    if (!there) { rmSync(f, { force: true }); continue; }
    try { if (readFileSync(f, 'utf8') === MARK) continue; } catch { /* it is new */ }
    writeFileSync(f + '.new', MARK, { mode: 0o755 }); chmodSync(f + '.new', 0o755); renameSync(f + '.new', f);
  }
}
