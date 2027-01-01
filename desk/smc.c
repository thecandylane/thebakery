// The fans and temperatures of an Apple Silicon Mac, from its SMC. fans.ts builds it (cc -framework IOKit) and reads it.
//   smc read   {"fans":[{"rpm","min","max","target","mode"}],"temps":{"Tp09":51.2,...}}; anyone may
//   smc run    root only: lines on stdin, "<fan> <rpm>" or "<fan> auto". When stdin ends, for whatever reason, every fan is macOS's again.
// As root it does this one thing: a speed is held between the fan's own least and most, and at HOT degrees the fans go to the most, whatever was asked.
// It says "took <fan>" on stdout when something else had the fan back meanwhile.
#include <IOKit/IOKitLib.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#define HOT 108.0f   // of the hottest spot on the chip, some 20 above its cores: a busy M1 Max shows 100 there while macOS leaves the fans at their least
#define COOL 98.0f
#define FANS 8

typedef struct { uint8_t major, minor, build, reserved; uint16_t release; } Vers;
typedef struct { uint16_t version, length; uint32_t cpu, gpu, mem; } Limit;
typedef struct { uint32_t size, type; uint8_t attributes; } Info;
typedef struct { uint32_t key; Vers vers; Limit limit; Info info; uint8_t result, status, cmd; uint32_t index; uint8_t bytes[32]; } Call;
_Static_assert(sizeof(Call) == 80, "the SMC takes 80 bytes");

static io_connect_t conn;
static uint32_t code(const char *k) { return (uint32_t)(uint8_t)k[0] << 24 | (uint32_t)(uint8_t)k[1] << 16 | (uint32_t)(uint8_t)k[2] << 8 | (uint8_t)k[3]; }
static int call(Call *in, Call *out) { size_t n = sizeof *out; memset(out, 0, n); return IOConnectCallStructMethod(conn, 2, in, sizeof *in, out, &n) == kIOReturnSuccess && out->result == 0; }
static int info(uint32_t key, Info *i) { Call in = {0}, out; in.key = key; in.cmd = 9; if (!call(&in, &out)) return 0; *i = out.info; return 1; }
static int get(uint32_t key, Info *i, uint8_t *bytes) { Call in = {0}, out; if (!info(key, i) || i->size > 32) return 0; in.key = key; in.info.size = i->size; in.cmd = 5; if (!call(&in, &out)) return 0; memcpy(bytes, out.bytes, 32); return 1; }
static int put(uint32_t key, const void *v, uint32_t size) { Info i; Call in = {0}, out; if (!info(key, &i) || i.size != size) return 0; in.key = key; in.info.size = size; in.cmd = 6; memcpy(in.bytes, v, size); return call(&in, &out); }
static int num(uint32_t key, float *v) {   // a number, whatever the SMC keeps it as
  Info i; uint8_t b[32];
  if (!get(key, &i, b)) return 0;
  if (i.type == code("flt ") && i.size == 4) { memcpy(v, b, 4); return 1; }
  if (i.type == code("ui8 ") && i.size == 1) { *v = b[0]; return 1; }
  return 0;
}
static uint32_t fan(int n, const char *what) { char k[5]; snprintf(k, sizeof k, "F%d%s", n, what); return code(k); }
static int fans(void) { float n = 0; return num(code("FNum"), &n) ? (n > FANS ? FANS : (int)n) : 0; }

// Every temperature key there is, found once.
static uint32_t temp[512]; static int temps;
static void findTemps(void) {
  Info i; uint8_t b[32];
  if (!get(code("#KEY"), &i, b)) return;
  uint32_t all = (uint32_t)b[0] << 24 | (uint32_t)b[1] << 16 | (uint32_t)b[2] << 8 | b[3];
  for (uint32_t n = 0; n < all && temps < 512; n++) {
    Call in = {0}, out; in.cmd = 8; in.index = n;
    if (call(&in, &out) && out.key >> 24 == 'T' && info(out.key, &i) && i.type == code("flt ")) temp[temps++] = out.key;
  }
}
static float hottest(void) { float most = 0, v; for (int n = 0; n < temps; n++) { char c = (char)(temp[n] >> 16); if ((c == 'p' || c == 'e' || c == 'g') && num(temp[n], &v) && v < 130 && v > most) most = v; } return most; }

static int readAll(void) {
  printf("{\"fans\":[");
  for (int n = 0, c = fans(); n < c; n++) {
    float rpm = 0, min = 0, max = 0, target = 0, mode = 0;
    num(fan(n, "Ac"), &rpm); num(fan(n, "Mn"), &min); num(fan(n, "Mx"), &max); num(fan(n, "Tg"), &target); num(fan(n, "Md"), &mode);
    printf("%s{\"rpm\":%.0f,\"min\":%.0f,\"max\":%.0f,\"target\":%.0f,\"mode\":%.0f}", n ? "," : "", rpm, min, max, target, mode);
  }
  printf("],\"temps\":{");
  findTemps();
  int first = 1;
  for (int n = 0; n < temps; n++) {
    float v; uint32_t k = temp[n]; char name[5] = { (char)(k >> 24), (char)(k >> 16), (char)(k >> 8), (char)k, 0 };
    if (!num(k, &v) || !(v > 5 && v < 130) || strpbrk(name, "\"\\")) continue;
    printf("%s\"%s\":%.1f", first ? "" : ",", name, v); first = 0;
  }
  printf("}}\n");
  return 0;
}

static volatile sig_atomic_t over;
static void stop(int s) { (void)s; over = 1; }
static float want[FANS]; static int held[FANS];
static void apply(int n, float rpm) {   // writes only what is not so already: a fan told the same thing again and again does not run evenly
  float min = 0, max = 0, mode = 0, target = 0; uint8_t manual = 1;
  if (!num(fan(n, "Mn"), &min) || !num(fan(n, "Mx"), &max) || max <= 0) return;
  if (rpm < min) rpm = min;
  if (rpm > max) rpm = max;
  int ours = num(fan(n, "Md"), &mode) && mode == 1;
  if (!ours) {
    if (held[n]) { printf("took %d\n", n); fflush(stdout); }
    if (!put(fan(n, "Md"), &manual, 1)) return;
  }
  held[n] = 1;
  if (!ours || !num(fan(n, "Tg"), &target) || target - rpm > 1 || rpm - target > 1) put(fan(n, "Tg"), &rpm, 4);
}
static void release(int n) { uint8_t automatic = 0; if (held[n]) { put(fan(n, "Md"), &automatic, 1); held[n] = 0; } want[n] = 0; }
static int run(void) {
  if (geteuid() != 0) { fputs("root only\n", stderr); return 1; }
  signal(SIGTERM, stop); signal(SIGINT, stop); signal(SIGHUP, stop); signal(SIGPIPE, SIG_IGN);
  int count = fans(), hot = 0, turn = 0; char line[64]; size_t len = 0;
  findTemps();
  while (!over) {
    struct pollfd p = { .fd = 0, .events = POLLIN };
    int r = poll(&p, 1, 250);   // looked at four times a second: the SMC forgets it over a sleep, and a fan taken back is not left to slow down
    if (r > 0) {
      char b; ssize_t got = 0;
      while (poll(&p, 1, 0) > 0 && (got = read(0, &b, 1)) == 1) {
        if (b != '\n') { if (len < sizeof line - 1) line[len++] = b; continue; }
        line[len] = 0; len = 0;
        int n = -1, rpm = 0; char word[8] = "";
        if (sscanf(line, "%d %7s", &n, word) != 2 || n < 0 || n >= count) continue;
        if (!strcmp(word, "auto")) { held[n] = 1; release(n); }   // also one that another program left at a speed
        else if ((rpm = atoi(word)) > 0) want[n] = (float)rpm;
      }
      if (got <= 0 && (p.revents & (POLLHUP | POLLIN))) break;   // the desk is gone
    }
    if (turn++ % 4 == 0) { float t = hottest(); hot = t >= HOT ? 1 : t <= COOL ? 0 : hot; }
    for (int n = 0; n < count; n++) if (want[n] > 0) apply(n, hot ? 1e6f : want[n]);
  }
  for (int n = 0; n < count; n++) release(n);
  return 0;
}

int main(int argc, char **argv) {
  io_service_t s = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("AppleSMC"));
  if (!s || IOServiceOpen(s, mach_task_self(), 0, &conn) != kIOReturnSuccess) { fputs("no SMC\n", stderr); return 1; }
  if (argc == 2 && !strcmp(argv[1], "read")) return readAll();
  if (argc == 2 && !strcmp(argv[1], "run")) return run();
  fputs("smc read | run\n", stderr);
  return 2;
}
