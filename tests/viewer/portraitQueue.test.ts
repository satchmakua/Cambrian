import { describe, it, expect } from 'vitest';
import { createRenderQueue } from '../../src/viewer/portrait';

/** a queue whose idle waits are counted and let through one tick later */
function harness() {
  const ran: string[] = [];
  let idles = 0;
  const q = createRenderQueue<string>(async () => {
    idles++;
    await Promise.resolve();
  });
  const job = (k: string) => async () => {
    ran.push(k);
    return `url:${k}`;
  };
  return { q, ran, job, idles: () => idles };
}

describe('the portrait queue', () => {
  it('draws the card being looked at ahead of every icon still waiting', async () => {
    // (first come first served, a clicked animal's portrait waited behind every census icon)
    const { q, ran, job } = harness();
    const icons = ['a', 'b', 'c', 'd'].map((k) => q.add(k, job(k), false));
    const card = q.add('card', job('card'), true);
    await Promise.all([...icons, card]);
    // the first icon may already be drawing when the card arrives; the card comes right after it
    expect(ran.indexOf('card')).toBeLessThanOrEqual(1);
    expect(ran.sort()).toEqual(['a', 'b', 'c', 'card', 'd']);
  });

  it('draws each portrait once, and moves a waiting one up when it is asked for urgently', async () => {
    const { q, ran, job } = harness();
    const first = q.add('a', job('a'), false);
    q.add('b', job('b'), false);
    q.add('c', job('c'), false);
    const again = q.add('c', job('c'), true);
    expect(await again).toBe('url:c');
    await first;
    await q.add('b', job('b'), false);
    expect(ran.filter((k) => k === 'c').length).toBe(1);
    expect(ran.indexOf('c')).toBeLessThan(ran.indexOf('b'));
  });

  it('waits for the page to be idle only for the jobs that are not urgent', async () => {
    const { q, job, idles } = harness();
    await q.add('x', job('x'), true);
    expect(idles()).toBe(0);
    await q.add('y', job('y'), false);
    expect(idles()).toBe(1);
  });

  it('a failed drawing fails its own request only', async () => {
    const q = createRenderQueue<string>(async () => undefined);
    const bad = q.add('bad', async () => {
      throw new Error('no context');
    }, false);
    const good = q.add('good', async () => 'url:good', false);
    await expect(bad).rejects.toThrow('no context');
    expect(await good).toBe('url:good');
  });
});

describe('a job that has the queue to itself', () => {
  it('runs next, ahead of the icons still waiting, without waiting for an idle page', async () => {
    const { q, ran, job, idles } = harness();
    const icons = ['a', 'b', 'c'].map((k) => q.add(k, job(k), false));
    const table = q.alone(async () => {
      ran.push('table');
      return 7;
    });
    expect(await table).toBe(7);
    // (the first icon's idle wait was already under way: the stage is lent before any icon is drawn)
    expect(ran).toEqual(['table']);
    expect(idles()).toBe(1);
    await Promise.all(icons);
    expect(ran).toEqual(['table', 'a', 'b', 'c']);
  });

  it('nothing else is drawn while it runs, however long that is, nor anything urgent', async () => {
    const { q, ran, job } = harness();
    let finish: () => void = () => undefined;
    const table = q.alone(
      () =>
        new Promise<string>((resolve) => {
          ran.push('table');
          finish = () => resolve('lent');
        }),
    );
    const card = q.add('card', job('card'), true);
    const icon = q.add('icon', job('icon'), false);
    for (let k = 0; k < 20; k++) await Promise.resolve();
    expect(ran).toEqual(['table']);
    finish();
    expect(await table).toBe('lent');
    await Promise.all([card, icon]);
    expect(ran).toEqual(['table', 'card', 'icon']);
  });

  it('waits its turn behind a drawing already under way', async () => {
    const { q, ran } = harness();
    let finish: () => void = () => undefined;
    const card = q.add(
      'card',
      () =>
        new Promise<string>((resolve) => {
          ran.push('card');
          finish = () => resolve('url:card');
        }),
      true,
    );
    const table = q.alone(async () => {
      ran.push('table');
      return 1;
    });
    for (let k = 0; k < 20; k++) await Promise.resolve();
    expect(ran).toEqual(['card']);
    finish();
    await Promise.all([card, table]);
    expect(ran).toEqual(['card', 'table']);
  });

  it('is run every time it is asked for: its result is not kept', async () => {
    const { q } = harness();
    let runs = 0;
    const once = (): Promise<number> => q.alone(async () => ++runs);
    expect(await once()).toBe(1);
    expect(await once()).toBe(2);
    // and it takes no portrait’s place: one asked for afterwards is drawn as ever
    expect(await q.add('a', async () => 'url:a', true)).toBe('url:a');
  });

  it('a failure fails its own request only, and the queue goes on', async () => {
    const { q, ran, job } = harness();
    const bad = q.alone(async () => {
      throw new Error('no stage');
    });
    const icon = q.add('icon', job('icon'), false);
    await expect(bad).rejects.toThrow('no stage');
    expect(await icon).toBe('url:icon');
    expect(await q.alone(async () => 'again')).toBe('again');
    expect(ran).toEqual(['icon']);
  });
});
