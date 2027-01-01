// The Linux wall's filter on system calls (bwrap.ts gives it to bubblewrap): what namespaces do not shut.
//   - vsock, the channel between a virtual machine and its host. No network namespace holds it. In WSL2 Windows serves its drives on it (port 50002 of WSL's own source, src/shared/inc/lxinitshared.h, read on
//     2026-12-27), so a program that speaks it could read C: with no mount, and start Windows programs' channels. A socket of that family is refused (EPERM).
//   - io_uring, which opens sockets past any such filter. It "is not there" (ENOSYS), and programs that can use it do without.
//   - system calls of another processor's kind (32 bit), which this filter does not read: not there either.
// It is the kernel's classic BPF: 8 bytes for each step, {code 16, jump if true 8, jump if false 8, value 32}, little-endian as both processors are.
const ARCH: Partial<Record<string, { audit: number; socket: number }>> = { x64: { audit: 0xc000003e, socket: 41 }, arm64: { audit: 0xc00000b7, socket: 198 } };
export const AF_VSOCK = 40, IO_URING_SETUP = 425, EPERM = 0x00050001, ENOSYS = 0x00050026, ALLOW = 0x7fff0000;
export function filterOf(arch: string = process.arch): Buffer {
  const a = ARCH[arch]; if (!a) throw new Error(`Not started: no fence for this processor (${arch})`);
  const LOAD = 0x20, EQ = 0x15, FROM = 0x35, RET = 0x06, steps: [number, number, number, number][] = [
    [LOAD, 0, 0, 4], [EQ, 0, 7, a.audit],          // 0 the processor's kind; another: 9
    [LOAD, 0, 0, 0], [FROM, 5, 0, 0x40000000],     // 2 the call's number; x32's numbers: 9
    [EQ, 4, 0, IO_URING_SETUP], [EQ, 0, 4, a.socket],   // 4 io_uring: 9; not a socket: 10
    [LOAD, 0, 0, 16], [EQ, 0, 2, AF_VSOCK],        // 6 the socket's family; another: 10
    [RET, 0, 0, EPERM], [RET, 0, 0, ENOSYS], [RET, 0, 0, ALLOW]];
  const b = Buffer.alloc(steps.length * 8); steps.forEach(([code, t, f, k], i) => { b.writeUInt16LE(code, i * 8); b[i * 8 + 2] = t; b[i * 8 + 3] = f; b.writeUInt32LE(k, i * 8 + 4); }); return b;
}
