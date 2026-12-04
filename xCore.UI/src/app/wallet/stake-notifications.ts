interface Stake {
  id: string;
  timestamp: number;
}

export class StakeNotifications {
  private seen = new Set<string>();
  private initialized = false;

  constructor(private since: number) { }

  observe(stakes: Stake[]): number {
    let count = 0;
    for (const stake of stakes) {
      if (!stake || !stake.id || !Number.isFinite(stake.timestamp) ||
          stake.timestamp < Math.floor(this.since) || this.seen.has(stake.id)) { continue; }
      this.seen.add(stake.id);
      if (this.initialized) { count++; }
    }
    this.initialized = true;
    return count;
  }
}
