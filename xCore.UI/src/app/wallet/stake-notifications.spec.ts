import { StakeNotifications } from './stake-notifications';

describe('Stake notifications', () => {
  it('skips the initial history and counts each subsequent stake once', () => {
    const tracker = new StakeNotifications(100);
    const first = {id: 'a', timestamp: 100};
    const second = {id: 'b', timestamp: 101};
    expect(tracker.observe([first])).toBe(0);
    expect(tracker.observe([first, second, second])).toBe(1);
    expect(tracker.observe([])).toBe(0);
    expect(tracker.observe([first, second])).toBe(0);
  });

  it('counts multiple new rewards after an empty wallet baseline and skips backfill', () => {
    const tracker = new StakeNotifications(100);
    expect(tracker.observe([])).toBe(0);
    expect(tracker.observe([{id: 'old', timestamp: 99}, {id: 'a', timestamp: 101},
      {id: 'b', timestamp: 101}])).toBe(2);
  });
});
