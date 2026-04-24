/**
 * Linux boot sequences — shared early phases diverge after PID 1 handoff.
 * Each step: id, phase, title, summary, component, pidHint, durationMs (simulated relative time).
 */
const BOOT_SEQUENCES = {
  systemd: [
    {
      id: "fw",
      phase: "Firmware",
      title: "Firmware & POST",
      summary:
        "UEFI or legacy BIOS runs power-on self-test, initializes hardware, discovers boot devices, and loads the first-stage bootloader from the ESP or MBR.",
      component: "UEFI / BIOS",
      pidHint: "—",
      durationMs: 2800,
    },
    {
      id: "bl1",
      phase: "Bootloader",
      title: "Bootloader stage 1",
      summary:
        "A small first stage (e.g., MBR code or UEFI shim) locates and loads the second stage — often GRUB — from disk.",
      component: "GRUB stage 1 / shim",
      pidHint: "—",
      durationMs: 450,
    },
    {
      id: "bl2",
      phase: "Bootloader",
      title: "GRUB & kernel selection",
      summary:
        "GRUB displays a menu (if configured), loads the selected Linux kernel image and initramfs into memory, then jumps into the kernel entry point.",
      component: "GRUB",
      pidHint: "—",
      durationMs: 700,
    },
    {
      id: "kern",
      phase: "Kernel",
      title: "Kernel startup",
      summary:
        "The kernel decompresses (if compressed), sets up memory management, discovers CPUs, loads built-in drivers, and unpacks the initramfs as a temporary root.",
      component: "Linux kernel",
      pidHint: "0",
      durationMs: 1400,
    },
    {
      id: "initrd",
      phase: "Kernel",
      title: "initramfs (early userspace)",
      summary:
        "Scripts and tools in the initramfs load needed drivers (e.g., disk/FS/LVM), may decrypt disks, then pivot_root to the real root filesystem.",
      component: "initramfs /init",
      pidHint: "1 (early)",
      durationMs: 4200,
    },
    {
      id: "handoff",
      phase: "Handoff",
      title: "Exec PID 1 — systemd",
      summary:
        "The kernel executes /sbin/init (often systemd). systemd becomes PID 1, inherits reaped zombies, and is responsible for bringing up the rest of userspace.",
      component: "systemd",
      pidHint: "1",
      durationMs: 180,
    },
    {
      id: "sysd1",
      phase: "systemd",
      title: "Unit loading & default target",
      summary:
        "systemd parses unit files, builds a dependency graph, and reaches default.target (often multi-user.target or graphical.target). Parallel startup is the default.",
      component: "systemd",
      pidHint: "1",
      durationMs: 6200,
    },
    {
      id: "sysd2",
      phase: "systemd",
      title: "Sockets, timers, targets",
      summary:
        "Socket units can start services on demand; timer units replace classic cron for many tasks; target units group boot milestones (network-online, etc.).",
      component: "systemd units",
      pidHint: "1",
      durationMs: 4100,
    },
    {
      id: "sysd3",
      phase: "systemd",
      title: "Late boot & getty",
      summary:
        "Remaining services start; getty@tty units provide login prompts; the system is ready for interactive use or remote access (sshd, etc.).",
      component: "getty, sshd, …",
      pidHint: "1",
      durationMs: 2800,
    },
  ],

  sysv: [
    {
      id: "fw",
      phase: "Firmware",
      title: "Firmware & POST",
      summary:
        "UEFI or legacy BIOS runs POST, initializes hardware, and loads the bootloader from the configured boot device.",
      component: "UEFI / BIOS",
      pidHint: "—",
      durationMs: 2800,
    },
    {
      id: "bl1",
      phase: "Bootloader",
      title: "Bootloader stage 1",
      summary:
        "First-stage code loads the second-stage bootloader (commonly GRUB) so the user can choose a kernel or use defaults.",
      component: "GRUB stage 1 / shim",
      pidHint: "—",
      durationMs: 450,
    },
    {
      id: "bl2",
      phase: "Bootloader",
      title: "GRUB & kernel selection",
      summary:
        "GRUB loads the kernel and initramfs, then transfers control to the kernel with the configured command line.",
      component: "GRUB",
      pidHint: "—",
      durationMs: 700,
    },
    {
      id: "kern",
      phase: "Kernel",
      title: "Kernel startup",
      summary:
        "The kernel initializes subsystems, loads the initramfs, and prepares to run the first userspace process.",
      component: "Linux kernel",
      pidHint: "0",
      durationMs: 1200,
    },
    {
      id: "initrd",
      phase: "Kernel",
      title: "initramfs (early userspace)",
      summary:
        "Early userspace mounts the real root (often after LVM, RAID, or LUKS setup), then execs the real init on the final root.",
      component: "initramfs /init",
      pidHint: "1 (early)",
      durationMs: 4800,
    },
    {
      id: "handoff",
      phase: "Handoff",
      title: "Exec PID 1 — SysV init",
      summary:
        "/sbin/init is the traditional SysV binary. It reads /etc/inittab for the default runlevel and spawns processes defined there (including getty lines).",
      component: "SysV init",
      pidHint: "1",
      durationMs: 150,
    },
    {
      id: "sysv1",
      phase: "SysV init",
      title: "Runlevels & /etc/rc*.d",
      summary:
        "Init transitions through boot scripts: often rcS.d for system setup, then the default runlevel (e.g., 2 or 3). Scripts are symlink farms with S/K prefixes and numeric order.",
      component: "/etc/rc?.d",
      pidHint: "1",
      durationMs: 5600,
    },
    {
      id: "sysv2",
      phase: "SysV init",
      title: "Serial/sequential service start",
      summary:
        "Services start mostly in script order within the runlevel; dependencies are implicit in numbering — less parallelism than systemd unless helpers are used.",
      component: "init scripts",
      pidHint: "1",
      durationMs: 9000,
    },
    {
      id: "sysv3",
      phase: "SysV init",
      title: "getty & multi-user",
      summary:
        "inittab lines respawn getty on consoles; network and daemons started by rc scripts complete multi-user mode.",
      component: "getty, inetd/sshd, …",
      pidHint: "1",
      durationMs: 3100,
    },
  ],

  upstart: [
    {
      id: "fw",
      phase: "Firmware",
      title: "Firmware & POST",
      summary:
        "Firmware initializes the machine, selects the boot device, and chain-loads the bootloader.",
      component: "UEFI / BIOS",
      pidHint: "—",
      durationMs: 2800,
    },
    {
      id: "bl1",
      phase: "Bootloader",
      title: "Bootloader stage 1",
      summary:
        "Minimal first stage loads GRUB or another loader capable of reading the kernel from disk.",
      component: "GRUB stage 1 / shim",
      pidHint: "—",
      durationMs: 450,
    },
    {
      id: "bl2",
      phase: "Bootloader",
      title: "GRUB & kernel selection",
      summary:
        "GRUB loads the kernel and initramfs; kernel command line may include parameters consumed by Upstart jobs later.",
      component: "GRUB",
      pidHint: "—",
      durationMs: 700,
    },
    {
      id: "kern",
      phase: "Kernel",
      title: "Kernel startup",
      summary:
        "Kernel brings up core subsystems and initramfs-based early userspace before switching to the real root.",
      component: "Linux kernel",
      pidHint: "0",
      durationMs: 1200,
    },
    {
      id: "initrd",
      phase: "Kernel",
      title: "initramfs (early userspace)",
      summary:
        "As with other setups, early init mounts root and execs the real PID 1 — historically /sbin/init linked to Upstart on Ubuntu-era systems.",
      component: "initramfs /init",
      pidHint: "1 (early)",
      durationMs: 4100,
    },
    {
      id: "handoff",
      phase: "Handoff",
      title: "Exec PID 1 — Upstart",
      summary:
        "Upstart becomes PID 1. It uses job configuration under /etc/init (and later .conf files) and an event model instead of static runlevels.",
      component: "Upstart",
      pidHint: "1",
      durationMs: 200,
    },
    {
      id: "up1",
      phase: "Upstart",
      title: "Events & job states",
      summary:
        "Jobs move through states (start, pre-start, spawned, post-start, running). Events like startup, runlevel, and filesystem trigger work.",
      component: "initctl / events",
      pidHint: "1",
      durationMs: 5200,
    },
    {
      id: "up2",
      phase: "Upstart",
      title: "D-Bus session & bridges",
      summary:
        "Many desktop integrations relied on D-Bus and Upstart bridging; services start when their start on conditions are satisfied.",
      component: "dbus, bridges",
      pidHint: "1",
      durationMs: 3900,
    },
    {
      id: "up3",
      phase: "Upstart",
      title: "Runlevel compatibility & login",
      summary:
        "Upstart could emulate runlevels for compatibility; getty and network jobs finish bringing the system to a usable state.",
      component: "getty, networking",
      pidHint: "1",
      durationMs: 2900,
    },
  ],
};

/**
 * Simplified dependency models (teaching). Edges are typical ordering / requires-style relations.
 * Coordinates in viewBox 0 0 560 120 unless noted.
 */
const DEPENDENCY_GRAPHS = {
  systemd: {
    title: "systemd — target & unit dependencies (simplified)",
    caption:
      "Targets group milestones; many units start in parallel once dependencies are satisfied.",
    viewBox: "0 0 560 132",
    nodes: [
      { id: "a", label: "sysinit.target", x: 8, y: 44, w: 108, h: 36 },
      { id: "b", label: "basic.target", x: 132, y: 44, w: 100, h: 36 },
      { id: "c", label: "network-online.target", x: 124, y: 8, w: 132, h: 32 },
      { id: "d", label: "multi-user.target", x: 276, y: 44, w: 128, h: 36 },
      { id: "e", label: "ssh.service", x: 424, y: 44, w: 100, h: 36 },
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "a", to: "c", dashed: true },
      { from: "b", to: "d" },
      { from: "c", to: "d" },
      { from: "d", to: "e" },
    ],
  },
  sysv: {
    title: "SysV — script order & runlevels (simplified)",
    caption:
      "Ordering is mostly numeric in rc?.d; K scripts stop services, S scripts start them.",
    viewBox: "0 0 560 100",
    nodes: [
      { id: "a", label: "/etc/rcS.d/", x: 8, y: 32, w: 96, h: 36 },
      { id: "b", label: "runlevel 2/3", x: 130, y: 32, w: 100, h: 36 },
      { id: "c", label: "S##network …", x: 252, y: 32, w: 112, h: 36 },
      { id: "d", label: "S##ssh …", x: 384, y: 32, w: 88, h: 36 },
      { id: "e", label: "getty (inittab)", x: 480, y: 32, w: 72, h: 36 },
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "c", to: "d" },
      { from: "d", to: "e" },
    ],
  },
  upstart: {
    title: "Upstart — events & job wiring (simplified)",
    caption:
      "Jobs react to events (startup, filesystem, net-device-up) instead of a single global runlevel graph.",
    viewBox: "0 0 560 120",
    nodes: [
      { id: "a", label: "startup", x: 8, y: 42, w: 88, h: 36 },
      { id: "b", label: "filesystem", x: 118, y: 42, w: 104, h: 36 },
      { id: "c", label: "dbus-daemon", x: 242, y: 42, w: 112, h: 36 },
      { id: "d", label: "networking", x: 372, y: 42, w: 104, h: 36 },
      { id: "e", label: "getty", x: 494, y: 42, w: 58, h: 36 },
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "c", to: "d", dashed: true },
      { from: "d", to: "e" },
    ],
  },
};

const LEGEND_ITEMS = [
  { key: "fw", label: "Firmware" },
  { key: "bl", label: "Bootloader" },
  { key: "kern", label: "Kernel" },
  { key: "init", label: "Init / PID 1" },
];

/**
 * Sample “real” relative timings (ms) per step id — educational stand-in for measured boot.
 * Not from your machine; use systemd-analyze on Linux for actual numbers.
 */
const REAL_BOOT_TIMINGS_MS = {
  systemd: {
    fw: 3150,
    bl1: 420,
    bl2: 680,
    kern: 1350,
    initrd: 5050,
    handoff: 95,
    sysd1: 7350,
    sysd2: 3950,
    sysd3: 2550,
  },
  sysv: {
    fw: 2980,
    bl1: 410,
    bl2: 720,
    kern: 1180,
    initrd: 5200,
    handoff: 140,
    sysv1: 5800,
    sysv2: 10200,
    sysv3: 2980,
  },
  upstart: {
    fw: 3050,
    bl1: 430,
    bl2: 690,
    kern: 1220,
    initrd: 4350,
    handoff: 175,
    up1: 4950,
    up2: 4100,
    up3: 2750,
  },
};

/**
 * Sample terminal output (Fedora-like laptop). Shown for teaching; not live from this page.
 */
const SYSTEMD_ANALYZE_SAMPLE = String.raw`Startup finished in 3.150s (firmware) + 1.100s (loader) + 1.350s (kernel) + 14.445s (userspace) = 20.045s
graphical.target reached after 14.412s in userspace.

$ systemd-analyze
Startup finished in 3.150s (firmware) + 1.100s (loader) + 1.350s (kernel) + 14.445s (userspace) = 20.045s

$ systemd-analyze blame
         5.050s plymouth-quit-wait.service
         3.950s NetworkManager-wait-online.service
         2.100s systemd-udev-settle.service
         1.850s dracut-initqueue.service
         1.200s systemd-tmpfiles-setup-dev.service
         0.950s auditd.service
         0.820s firewalld.service
         0.650s ModemManager.service
         0.520s boot-efi.mount
         0.410s systemd-journal-flush.service
         0.320s cups.service
         0.280s gdm.service
         0.210s rsyslog.service
         0.180s systemd-user-sessions.service
         0.120s systemd-logind.service
         0.095s systemd-remount-fs.service
          …

$ systemd-analyze critical-chain
The time after the unit became active or started is printed after the "@" character.
The time the unit took to start is printed after the "+" character.

multi-user.target @14.412s
└─getty.target @14.400s
  └─getty@tty1.service @14.380s
    └─systemd-user-sessions.service @14.200s
      └─remote-fs.target @14.100s
        └─network-online.target @13.950s
          └─NetworkManager-wait-online.service @8.000s +5.950s
            └─NetworkManager.service @2.100s +5.850s
              └─dbus.service @1.950s +0.120s
                └─basic.target @1.900s
                  └─sockets.target @1.900s
                    └─systemd-initctl.socket @1.900s
                      └─sysinit.target @1.850s
                        └─systemd-tmpfiles-setup.service @0.800s +0.950s
                          └─local-fs.target @0.780s
                            └─boot-efi.mount @0.200s +0.520s
                              └─systemd-fsck@dev-disk-by-uuid-XXXX.service @0.100s +0.080s
                                └─dev-disk-by-uuid-XXXX.device @0.080s`;
