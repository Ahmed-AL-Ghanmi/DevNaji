/**
 * Calendar recurrence expansion (pure function, no database).
 * Regression tests for two bugs found in the PR #2 review:
 *  - daily events that started more than ~400 days before the viewed range disappeared;
 *  - monthly events on the 29th–31st drifted permanently (Jan 31 → Mar 3 → Apr 3 …).
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { expandRecurring } = require('../src/controllers/workspaceController')._internal;

const D = (s) => new Date(s);
const days = (occ) => occ.map(o => o.starts_at.slice(0, 10));

describe('expandRecurring', () => {
    it('shows a daily event that started years before the viewed month', () => {
        const occ = expandRecurring({ id: 1, starts_at: D('2024-01-01T09:00:00Z'), recurrence: 'daily' },
            D('2026-12-01T00:00:00Z'), D('2026-12-31T23:59:59Z'));
        assert.equal(occ.length, 31);
        assert.equal(occ[0].starts_at, '2026-12-01T09:00:00.000Z');
        assert.equal(occ[30].starts_at, '2026-12-31T09:00:00.000Z');
    });

    it('keeps weekly events on the same weekday and time', () => {
        const occ = expandRecurring({ id: 2, starts_at: '2020-01-06 14:30:00', recurrence: 'weekly' }, // a Monday
            D('2026-12-01T00:00:00Z'), D('2026-12-31T23:59:59Z'));
        assert.deepEqual(days(occ), ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
        assert.ok(occ.every(o => new Date(o.starts_at).getUTCDay() === 1 && o.starts_at.endsWith('T14:30:00.000Z')));
    });

    it('clamps monthly events to short months without drifting', () => {
        const occ = expandRecurring({ id: 3, starts_at: D('2026-01-31T10:00:00Z'), recurrence: 'monthly' },
            D('2026-01-01T00:00:00Z'), D('2026-06-30T23:59:59Z'));
        assert.deepEqual(days(occ), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30']);
    });

    it('handles leap years and long-running monthly events', () => {
        const occ = expandRecurring({ id: 4, starts_at: D('2019-08-29T08:00:00Z'), recurrence: 'monthly' },
            D('2028-02-01T00:00:00Z'), D('2028-03-31T23:59:59Z'));
        assert.deepEqual(days(occ), ['2028-02-29', '2028-03-29']);
    });

    it('returns nothing for events that start after the range', () => {
        const occ = expandRecurring({ id: 5, starts_at: D('2027-05-01T08:00:00Z'), recurrence: 'daily' },
            D('2026-12-01T00:00:00Z'), D('2026-12-31T23:59:59Z'));
        assert.equal(occ.length, 0);
    });

    it('starts at the first occurrence when the event begins inside the range', () => {
        const occ = expandRecurring({ id: 6, starts_at: D('2026-12-20T10:00:00Z'), recurrence: 'weekly' },
            D('2026-12-01T00:00:00Z'), D('2026-12-31T23:59:59Z'));
        assert.deepEqual(days(occ), ['2026-12-20', '2026-12-27']);
    });
});
