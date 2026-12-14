// Client side of the shared world (see server.js). Degrades to solo play if the room is unavailable.

const GEN_LIFETIME = 6 * 3600 * 1000; // a repaired generator runs this long before failing again

export const net = {
  online: false, id: null, canWrite: false,
  flags: {}, notes: [], players: [], events: [],
  handlers: {},
  room: null,
  on(type, fn) { (this.handlers[type] ||= []).push(fn); },
  emit(type, data) { (this.handlers[type] || []).forEach((f) => f(data)); },
  send(msg) { try { this.room?.send(msg); } catch {} },

  shared(key) {
    const v = this.flags[key];
    if (key === 'generator') return !!v && Date.now() - v < GEN_LIFETIME;
    return !!v;
  },
  setShared(key, value) {
    if (key === 'generator') this.flags[key] = value ? Date.now() : 0; else this.flags[key] = !!value;
    this.send({ type: 'flag', key, value: !!value });
  },
  notesAt(loc) { return this.notes.filter((n) => n.loc === loc).slice(-4); },
  playersAt(loc) { return this.players.filter((p) => p.loc === loc && p.id !== this.id); },

  async connect(hello) {
    if (typeof WebsimSocket === 'undefined') return;
    try {
      const room = await WebsimSocket.joinRoom();
      this.room = room;
      room.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.type === 'welcome') {
          Object.assign(this, { online: true, id: m.id, canWrite: m.canWrite, flags: m.flags || {}, notes: m.notes || [], players: m.players || [], events: m.events || [] });
          this.send({ type: 'hello', ...hello() });
          this.emit('world');
        } else if (m.type === 'players') { this.players = m.players; this.emit('players'); }
        else if (m.type === 'flag') { this.flags[m.key] = m.value; this.emit('world'); }
        else if (m.type === 'note') { this.notes.push(m.note); this.emit('note', m.note); }
        else if (m.type === 'event') { this.events.push(m.event); this.emit('event', m.event); }
        else if (m.type === 'say' || m.type === 'sys') this.emit(m.type, m);
      };
      room.onreconnect = () => this.send({ type: 'hello', ...hello() });
      room.onclose = () => { this.online = false; this.emit('players'); };
    } catch (err) {
      console.warn('Shared world unavailable, playing solo.', err);
    }
  },
};
