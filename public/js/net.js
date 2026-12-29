import { server } from './config.js';

const KEY = 'beamduel-seat';

function seat(value) {
  try {
    if (value === null) sessionStorage.removeItem(KEY);
    else if (value) sessionStorage.setItem(KEY, JSON.stringify(value));
    return JSON.parse(sessionStorage.getItem(KEY));
  } catch {
    return value ?? null;
  }
}

export class Net {
  constructor(onMessage, onDown) {
    this.onMessage = onMessage;
    this.onDown = onDown;
    this.seat = seat();
    this.ws = null;
    this.retries = 0;
  }

  open(first) {
    this.wanted = true;
    clearTimeout(this.timer);
    const old = this.ws;
    this.ws = null;
    old?.close();
    const ws = new WebSocket(`${server.replace(/^http/, 'ws')}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.retries = 0;
      ws.send(JSON.stringify(first));
    };
    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      const msg = JSON.parse(event.data);
      if (msg.t === 'joined') this.seat = seat({ code: msg.code, token: msg.token }) ?? { code: msg.code, token: msg.token };
      if (msg.t === 'expired') this.forget();
      this.onMessage(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws || !this.wanted) return;
      this.ws = null;
      const canResume = !!this.seat && this.retries < 12;
      this.onDown(canResume);
      if (!canResume) return this.forget();
      this.retries += 1;
      this.timer = setTimeout(() => this.resume(), Math.min(3000, 400 * this.retries));
    };
  }

  peek(code) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${server.replace(/^http/, 'ws')}/ws`);
      const timer = setTimeout(() => ws.close(), 70000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'look', code }));
      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.t !== 'kind') return;
        resolve(msg.kind);
        ws.close();
      };
      ws.onclose = () => {
        clearTimeout(timer);
        reject(new Error('closed'));
      };
    });
  }

  rooms() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${server.replace(/^http/, 'ws')}/ws`);
      const timer = setTimeout(() => ws.close(), 70000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'rooms' }));
      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.t !== 'rooms') return;
        resolve(msg.list);
        ws.close();
      };
      ws.onclose = () => {
        clearTimeout(timer);
        reject(new Error('closed'));
      };
    });
  }

  resume() {
    if (this.seat) this.open({ t: 'resume', ...this.seat });
  }

  send(msg) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg));
  }

  forget() {
    this.wanted = false;
    this.seat = null;
    seat(null);
    clearTimeout(this.timer);
  }

  leave() {
    this.send({ t: 'leave' });
    this.forget();
    this.ws?.close();
    this.ws = null;
  }
}
