import { describe, it, expect } from 'vitest';
import {
  shows,
  getShow,
  getUpcomingShow,
  getPastShows,
  getShowEra,
} from '../../lib/shows/registry';

/**
 * `getUpcomingShow()` drives the "Coming Next" sticky on every recap page,
 * so a mistake here is invisible in code review but wrong on four-month-old
 * public URLs. These lock down the contract.
 */
describe('getUpcomingShow', () => {
  // Dec 2026: Green Oaks has aired and no next show is dated yet, so the
  // recap pages show "Next show coming soon". When a show gets a nextDate,
  // flip this to assert it is returned.
  it('returns null while no upcoming show has a date', () => {
    expect(getUpcomingShow()).toBeNull();
  });

  it('ignores undated upcoming shows (MotW between episodes)', () => {
    const undated = shows.filter((s) => getShowEra(s) === 'upcoming' && !s.nextDate);
    expect(undated.length).toBeGreaterThan(0);
    expect(undated).not.toContain(getUpcomingShow());
  });

  it('only ever returns a dated show that is upcoming or live, never past', () => {
    const upcoming = getUpcomingShow();
    if (!upcoming) return;
    expect(['upcoming', 'live']).toContain(getShowEra(upcoming));
    expect(upcoming.nextDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(upcoming.venue).toBeTruthy();
    expect(upcoming.description).toBeTruthy();
  });
});

describe('show registry integrity', () => {
  it('has no duplicate show ids', () => {
    const ids = shows.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('registers Green Oaks as a past show with its YouTube recap', () => {
    const go = getShow('green-oaks');
    expect(go).toBeDefined();
    expect(getShowEra(go!)).toBe('past');
    expect(go!.nextDate).toBeUndefined();
    expect(go!.recap).toMatchObject({
      kind: 'external',
      url: 'https://www.youtube.com/watch?v=Gwi1Xvx_A_4',
    });
  });

  it('registers Episode Four as a past show with a recap pointer', () => {
    const ep4 = getShow('monster-of-the-week-ep4');
    expect(ep4).toBeDefined();
    expect(getShowEra(ep4!)).toBe('past');
    expect(ep4!.recap).toEqual({
      kind: 'firestore',
      recapId: 'monster-of-the-week-2026-10-24',
    });
  });

  it('registers Episode Three as a past show with a recap pointer', () => {
    const ep3 = getShow('monster-of-the-week-ep3');
    expect(ep3).toBeDefined();
    expect(getShowEra(ep3!)).toBe('past');
    expect(ep3!.recap).toEqual({
      kind: 'firestore',
      recapId: 'monster-of-the-week-2026-09-19',
    });
  });

  it('keeps every past show reachable via a recap or youtube link', () => {
    for (const show of getPastShows()) {
      const reachable = Boolean(show.recap || show.youtubeUrl);
      expect(reachable, `${show.id} has no recap or youtubeUrl`).toBe(true);
    }
  });
});
