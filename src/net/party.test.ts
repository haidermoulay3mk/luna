// Built with help from Claude (Anthropic).
// Online party: a friend types the code and really joins (Boss: "it says joining, but you never
// actually join"). PeerJS is replaced by an in-memory fake that behaves like the real one where it
// matters: the "json" channel drops messages over 16 KB, the server can drop the host, and a link
// can hang without ever opening or failing.
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => {
  type Fn = (...a: unknown[]) => void;
  class Emitter {
    private handlers = new Map<string, Fn[]>();
    on(e: string, f: Fn) {
      this.handlers.set(e, [...(this.handlers.get(e) ?? []), f]);
      return this;
    }
    once(e: string, f: Fn) {
      const w = Object.assign((...a: unknown[]) => {
        this.off(e, f);
        f(...a);
      }, { orig: f });
      return this.on(e, w);
    }
    off(e: string, f: Fn) {
      this.handlers.set(e, (this.handlers.get(e) ?? []).filter((h) => h !== f && (h as { orig?: Fn }).orig !== f));
      return this;
    }
    emit(e: string, ...a: unknown[]) {
      for (const h of [...(this.handlers.get(e) ?? [])]) h(...a);
    }
  }
  const server = new Map<string, FakePeer>();
  const opts = { stallLinks: 0, stallForever: false };
  let guests = 0;

  class FakeConn extends Emitter {
    open = false;
    closed = false;
    other: FakeConn | null = null;
    constructor(public peer: string, public serialization: string) {
      super();
    }
    send(data: unknown) {
      const size = typeof data === 'string' ? data.length : JSON.stringify(data).length;
      // Real PeerJS 1.5: the json channel refuses anything this big (no error reaches the sender).
      if (this.serialization === 'json' && size >= 16300) return;
      const to = this.other;
      if (this.open && to) setTimeout(() => to.open && to.emit('data', data), 1);
    }
    close() {
      if (this.closed) return;
      this.closed = true;
      this.open = false;
      this.emit('close');
      this.other?.close();
    }
  }

  class FakePeer extends Emitter {
    id: string;
    disconnected = false;
    destroyed = false;
    constructor(idOrOptions?: unknown) {
      super();
      this.id = typeof idOrOptions === 'string' ? idOrOptions : `guest-${++guests}`;
      setTimeout(() => this.register(), 5);
    }
    private register() {
      if (this.destroyed) return;
      server.set(this.id, this);
      this.emit('open', this.id);
    }
    connect(dst: string, o: { serialization: string }) {
      const mine = new FakeConn(dst, o.serialization);
      setTimeout(() => {
        const host = server.get(dst);
        if (!host || host.disconnected) {
          this.emit('error', { type: 'peer-unavailable' });
          return;
        }
        if (opts.stallForever || opts.stallLinks > 0) {
          opts.stallLinks--;
          return; // the offer vanishes: no answer, no error (a frozen or unreachable device)
        }
        const theirs = new FakeConn(this.id, o.serialization);
        mine.other = theirs;
        theirs.other = mine;
        host.emit('connection', theirs);
        mine.open = theirs.open = true;
        theirs.emit('open');
        mine.emit('open');
      }, 20);
      return mine;
    }
    /** The server dropped this device (e.g. the phone switched to WhatsApp to send the code). */
    dropFromServer() {
      server.delete(this.id);
      this.disconnected = true;
      this.emit('error', { type: 'network' });
      this.emit('disconnected', this.id);
    }
    reconnect() {
      if (!this.disconnected) throw new Error('not disconnected');
      this.disconnected = false;
      setTimeout(() => this.register(), 5);
    }
    destroy() {
      this.destroyed = true;
      this.disconnected = true;
      server.delete(this.id);
    }
  }
  return { server, opts, FakePeer, reset: () => { server.clear(); opts.stallLinks = 0; opts.stallForever = false; } };
});

vi.mock('peerjs', () => ({ Peer: net.FakePeer }));

/** Each device gets its own copy of the game and the party code, like two real browsers. */
async function device() {
  vi.resetModules();
  await import('peerjs'); // loaded up front: party.ts imports it lazily, outside the fake clock
  const party = await import('./party');
  const game = await import('../store/gameStore');
  /** The same game update the host sends. */
  const snapshotForTest = () => {
    const { mission, ...s } = game.useGameStore.getState();
    return { ...s, missionId: mission.id };
  };
  return {
    useParty: party.useParty,
    useGameStore: game.useGameStore,
    JOIN_TIMEOUT_MS: party.JOIN_TIMEOUT_MS,
    remotePositions: party.remotePositions,
    currentEvent: game.currentEvent,
    snapshotForTest,
  };
}

const flush = (ms = 200) => vi.advanceTimersByTimeAsync(ms);

describe('online party: joining a friend', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    net.reset();
    window.localStorage.clear(); // no commander saved by the test before
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function hostParty() {
    const host = await device();
    void host.useParty.getState().create('Maya');
    await flush();
    const code = host.useParty.getState().code;
    expect(host.useParty.getState().status).toBe('lobby');
    expect(code).toMatch(/^[A-Z0-9]{5}$/);
    return { host, code: code as string };
  }

  it('a friend types the code and lands in the lobby with the host', async () => {
    const { host, code } = await hostParty();
    const guest = await device();
    void guest.useParty.getState().join(code.toLowerCase(), 'Sami');
    await flush();
    expect(guest.useParty.getState().status).toBe('lobby');
    expect(guest.useParty.getState().members.map((m) => m.name)).toEqual(['Maya', 'Sami']);
    expect(host.useParty.getState().members.map((m) => m.name)).toEqual(['Maya', 'Sami']);
  });

  it('the guest really gets the host game when it starts, even a big update (over 16 KB)', async () => {
    const { host, code } = await hostParty();
    const guest = await device();
    void guest.useParty.getState().join(code, 'Sami');
    await flush();
    guest.useParty.getState().setReady(true);
    await flush();
    // A large but ordinary game update (the old json channel silently dropped these).
    host.useGameStore.setState({ weather: { note: 'x'.repeat(40000) } as never });
    host.useParty.getState().start();
    await flush(500);
    expect(guest.useParty.getState().status).toBe('playing');
    expect(guest.useGameStore.getState().screen).toBe(host.useGameStore.getState().screen);
    expect((guest.useGameStore.getState().weather as unknown as { note: string }).note).toHaveLength(40000);
  });

  it('the host phone dropping off the party service comes back, and the friend can still join', async () => {
    const { host, code } = await hostParty();
    const hostPeer = net.server.get(`luna-solone-party-${code}`)!;
    hostPeer.dropFromServer();
    expect(host.useParty.getState().error).not.toBeNull();
    await flush(3000);
    expect(net.server.has(`luna-solone-party-${code}`)).toBe(true);
    expect(host.useParty.getState().error).toBeNull();
    const guest = await device();
    void guest.useParty.getState().join(code, 'Sami');
    await flush();
    expect(guest.useParty.getState().status).toBe('lobby');
  });

  it('a link that hangs is tried again instead of "Joining…" forever', async () => {
    const { host, code } = await hostParty();
    net.opts.stallLinks = 1;
    const guest = await device();
    void guest.useParty.getState().join(code, 'Sami');
    await flush(1000);
    expect(guest.useParty.getState().status).toBe('connecting');
    await flush(7000);
    expect(guest.useParty.getState().status).toBe('lobby');
    // The friend shows up once, not twice.
    expect(host.useParty.getState().members).toHaveLength(2);
  });

  it('if the party can never be reached, joining stops with a clear message', async () => {
    const { code } = await hostParty();
    net.opts.stallForever = true;
    const guest = await device();
    void guest.useParty.getState().join(code, 'Sami');
    await flush(guest.JOIN_TIMEOUT_MS + 500);
    const s = guest.useParty.getState();
    expect(s.status).toBe('error');
    expect(s.error).toMatch(/Could not reach your friend's party/);
  });

  it('a wrong code says so (after looking twice)', async () => {
    await hostParty();
    const guest = await device();
    void guest.useParty.getState().join('ZZZZZ', 'Sami');
    await flush(5000);
    expect(guest.useParty.getState().status).toBe('error');
    expect(guest.useParty.getState().error).toMatch(/No party with that code/);
  });

  // ---- 22 December: nothing a stranger's device sends is trusted ----

  /** Host and guest in a running game, plus the guest's raw line to the host and back. */
  async function playing() {
    const { host, code } = await hostParty();
    const guest = await device();
    void guest.useParty.getState().join(code, 'Sami');
    await flush();
    guest.useParty.getState().setReady(true);
    await flush();
    host.useParty.getState().start();
    await flush(500);
    expect(guest.useParty.getState().status).toBe('playing');
    return { host, guest, code };
  }
  /** A cheating or broken device that joins by hand and sends whatever it likes. */
  async function stranger(code: string) {
    const peer = new net.FakePeer();
    await flush(10);
    const conn = peer.connect(`luna-solone-party-${code}`, { serialization: 'binary' });
    await flush(50);
    return { id: peer.id, say: async (msg: unknown) => {
      conn.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
      await flush(300);
    } };
  }
  const shared = ['screen', 'world', 'state', 'step', 'briefingPage', 'outcome', 'solReports', 'ripple', 'rippleOpen', 'chapterShown', 'flightTarget', 'arrival', 'progress'] as const;

  it('a crew plays the whole story: every real game update passes the check, on both devices', async () => {
    const { host, guest } = await playing();
    const seen = new Set<number>();
    for (let step = 0; step < 400 && host.useGameStore.getState().screen !== 'ending'; step++) {
      const s = host.useGameStore.getState();
      if (s.screen === 'flight') s.arrive({ hits: 1, astronauts: 1, flares: 0, autopilot: false, safety: 85 });
      else if (s.screen === 'hop') s.finishHop({ hits: 0, astronauts: 0, flares: 0, autopilot: true });
      else if (s.screen === 'board') s.boardRocket();
      else if (s.screen === 'summit') s.showEnding();
      else if (s.screen !== 'play') s.world === 'moon' && s.progress!.storyIndex >= 12 ? s.launchToMars() : s.playNextStory();
      else if (s.step === 'walk') s.reachObjective();
      else if (s.step === 'briefing') s.begin();
      else if (s.state.phase === 'choosing') {
        seen.add(s.mission.id);
        // Both vote, through the real buttons; the card resolves when the last vote arrives.
        const choice = s.mission.eventIds.length && host.currentEvent(s)!.choices[step % 2].id;
        s.choose(choice as string);
        await flush(200);
        guest.useGameStore.getState().choose(choice as string);
      } else if (s.state.phase === 'outcome') s.next();
      else if (s.state.phase === 'paused') s.retry();
      else s.progress!.storyIndex >= 12 && s.world === 'moon' ? s.launchToMars() : s.playNextStory();
      await flush(300);
      const h = JSON.parse(JSON.stringify(host.useGameStore.getState()));
      const g = JSON.parse(JSON.stringify(guest.useGameStore.getState()));
      for (const key of shared) expect(g[key], `${key} at step ${step} (${h.screen}, mission ${h.mission.id})`).toEqual(h[key]);
      expect(g.mission.id).toBe(h.mission.id);
    }
    expect(seen.size).toBeGreaterThanOrEqual(12);
  });

  it('the host ignores broken and made-up messages from a guest', async () => {
    const { host, code } = await playing();
    const bad = await stranger(code);
    for (const junk of ['', 'not json', 'null', '[]', '5', '{"t":"hello"}', '{"t":"hello","name":7}', { t: 'nope' }]) await bad.say(junk);
    expect(host.useParty.getState().members).toHaveLength(2);
    await bad.say({ t: 'hello', name: '<b>Eve</b>\u0007 with a very long name' });
    expect(host.useParty.getState().members[2].name).toBe('bEve/b with a ve');

    const good = { world: 'moon', x: 1, y: 0, z: 2, yaw: 0, speed: 0, air: false, screen: 'play' };
    await bad.say({ t: 'pos', p: good });
    expect(host.remotePositions[bad.id]).toEqual(good);
    for (const p of [null, 'here', { ...good, x: null }, { ...good, x: 1e9 }, { ...good, z: '3' }, { ...good, world: 'sun' }, { ...good, screen: 'x' }, { ...good, air: 1 }]) await bad.say({ t: 'pos', p });
    expect(host.remotePositions[bad.id]).toEqual(good);
    await bad.say('{"t":"pos","p":{"world":"moon","x":1e999,"y":0,"z":0,"yaw":0,"speed":0,"air":false,"screen":"play"}}'); // Infinity
    expect(host.remotePositions[bad.id]).toEqual(good);

    const before = host.useGameStore.getState();
    for (const name of ['signIn', 'newStory', 'setDifficulty', 'playMission', 'choose', 'arrive', '__proto__', 'constructor', 7]) await bad.say({ t: 'act', name, args: [1, 2] });
    expect(host.useGameStore.getState().progress).toEqual(before.progress);
    expect(host.useGameStore.getState().screen).toBe(before.screen);
    await bad.say({ t: 'ready', ready: 'yes' });
    expect(host.useParty.getState().members[2].ready).toBe(false);
  });

  it('only a real choice on the card on screen counts as a vote', async () => {
    const { host, code } = await playing();
    const bad = await stranger(code);
    await bad.say({ t: 'hello', name: 'Eve' });
    const s = host.useGameStore.getState();
    s.playNextStory();
    if (host.useGameStore.getState().screen === 'flight') host.useGameStore.getState().arrive({ hits: 0, astronauts: 0, autopilot: true });
    const event = host.currentEvent(host.useGameStore.getState())!;
    const vote = { t: 'vote', eventId: event.id, choiceId: event.choices[0].id };
    await bad.say(vote); // the story is still being read: too early
    expect(host.useParty.getState().voted).toEqual([]);
    host.useGameStore.getState().begin();
    await flush();
    for (const v of [{ ...vote, choiceId: 'free-win' }, { ...vote, eventId: 'm2e1' }, { ...vote, choiceId: 'm2e1a' }, { t: 'vote' }, { ...vote, choiceId: ['a'] }]) await bad.say(v);
    expect(host.useParty.getState().voted).toEqual([]);
    await bad.say(vote);
    expect(host.useParty.getState().voted).toEqual([bad.id]);
  });

  it('a guest keeps the last good game when the host sends a broken one, and never lets it replace the buttons', async () => {
    const { host, guest, code } = await playing();
    const line = net.server.get(`luna-solone-party-${code}`)!;
    expect(line).toBeTruthy();
    const snap = JSON.parse(JSON.stringify(host.snapshotForTest()));
    const { readHostMsg } = await import('./messages');
    const read = (change: object) => readHostMsg(JSON.stringify({ t: 'game', snap: { ...snap, ...change } }));
    expect(read({})).not.toBeNull();
    const broken: object[] = [
      { screen: 'nowhere' }, { world: 'sun' }, { missionId: 999 }, { state: null }, { state: { ...snap.state, parts: { ...snap.state.parts, solar: null } } },
      { state: { ...snap.state, parts: { ...snap.state.parts, solar: 5000 } } }, { state: { ...snap.state, phase: 'won' } }, { state: { ...snap.state, eventIndex: -1 } },
      { state: { ...snap.state, missionId: snap.missionId === 1 ? 2 : 1 } }, { state: { ...snap.state, log: 'x' } }, { step: 'fly' }, { briefingPage: 1.5 }, { flightTarget: 99 },
      { chapterShown: 0 }, { solReports: [{}] }, { outcome: { eventId: 'x' } }, { ripple: {} }, { weather: { effects: 'x' } }, { progress: { name: 'x' } }, { whyOpen: 'yes' },
    ];
    for (const change of broken) expect(read(change), JSON.stringify(change).slice(0, 80)).toBeNull();
    // Fields we do not know (here, one of the game's own actions) are dropped.
    const extra = read({ signIn: 'gone', leave: 1 }) as { snap: object };
    expect(extra.snap).not.toHaveProperty('signIn');
    expect(extra.snap).not.toHaveProperty('leave');
    expect(readHostMsg(JSON.stringify({ t: 'roster', members: Array(5).fill({ id: 'a', name: 'A', role: 0, ready: true, host: true }), status: 'lobby' }))).toBeNull();
    expect(readHostMsg(JSON.stringify({ t: 'roster', members: [{ id: '__proto__', name: 'A', role: 0, ready: true, host: true }], status: 'lobby' }))).toBeNull();
    expect(readHostMsg(JSON.stringify({ t: 'votes', voted: [1] }))).toBeNull();
    expect(typeof guest.useGameStore.getState().signIn).toBe('function');
  });

  it('when the host leaves, the guest is told and gets their own game back', async () => {
    const { host, code } = await hostParty();
    const guest = await device();
    guest.useGameStore.getState().signIn('Sami', 'explorer');
    void guest.useParty.getState().join(code, 'Sami');
    await flush();
    host.useParty.getState().start();
    await flush(500);
    expect(guest.useGameStore.getState().progress?.name).toBe('Maya');
    host.useParty.getState().leave();
    await flush();
    expect(guest.useParty.getState()).toMatchObject({ status: 'error', error: 'The host left the party. You can still play solo.' });
    expect(guest.useGameStore.getState().progress).toMatchObject({ name: 'Sami', difficulty: 'explorer' });
    expect(guest.useGameStore.getState().screen).toBe('system');
    guest.useGameStore.getState().goHome(); // the buttons work again, without a party
    expect(guest.useGameStore.getState().screen).toBe('home');
  });

  it('a network that blocks the party service says so kindly', async () => {
    const guest = await device();
    vi.spyOn(net.FakePeer.prototype as unknown as { register: () => void }, 'register').mockImplementation(function (this: { emit: (e: string, x: unknown) => void }) {
      this.emit('error', { type: 'network' });
    });
    for (const start of [() => guest.useParty.getState().join('ABCDE', 'Sami'), () => guest.useParty.getState().create('Sami')]) {
      void start();
      await flush();
      expect(guest.useParty.getState()).toMatchObject({ status: 'error', error: "Crew mode can't connect on this network. You can still play solo." });
    }
    vi.restoreAllMocks();
  });
});
