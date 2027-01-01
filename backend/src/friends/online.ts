/** Dianggap online bila aplikasinya masih memberi kabar dalam rentang ini. */
export const ONLINE_WINDOW_MS = 60_000;

export const isOnline = (lastSeenAt: Date | null, now = Date.now()) =>
  lastSeenAt !== null && now - lastSeenAt.getTime() < ONLINE_WINDOW_MS;
