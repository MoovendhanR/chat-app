/**
 * Tracks which users are online. A user can have several sockets (tabs/devices);
 * they are online while at least one is connected. In-memory, so it is correct
 * for a single server process.
 */
export class PresenceTracker {
  private readonly sockets = new Map<string, Set<string>>();

  /** Returns true when this is the user's first socket (they just came online). */
  add(userId: string, socketId: string): boolean {
    const set = this.sockets.get(userId);
    if (set) {
      set.add(socketId);
      return false;
    }
    this.sockets.set(userId, new Set([socketId]));
    return true;
  }

  /** Returns true when this was the user's last socket (they just went offline). */
  remove(userId: string, socketId: string): boolean {
    const set = this.sockets.get(userId);
    if (!set) return false;
    set.delete(socketId);
    if (set.size > 0) return false;
    this.sockets.delete(userId);
    return true;
  }

  isOnline(userId: string): boolean {
    return this.sockets.has(userId);
  }

  onlineUserIds(): string[] {
    return [...this.sockets.keys()];
  }
}
