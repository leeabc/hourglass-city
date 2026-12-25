/** Workers that build models and noise, and the queue in front of them. */
import type { MeshData, Sight } from "./kit.ts";

/** Something to be made: a model or a noise by name, how it will be looked at, and what to call the result. */
export interface Order { key: string; name: string; sight?: Sight }

export class Crew {
  private idle: Worker[] = [];
  private queue: Order[] = [];
  private size = 0;
  private waiting = new Map<string, (data: never) => void>();

  /** `script` is the text of the bundled worker, which keeps the game in one file. */
  constructor(script: string) {
    const url = URL.createObjectURL(new Blob([script], { type: "text/javascript" }));
    for (; this.size < Math.min(6, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)); this.size++) {
      const w = new Worker(url);
      w.onmessage = (e: MessageEvent<{ key: string; data: never }>) => {
        this.waiting.get(e.data.key)?.(e.data.data);
        this.waiting.delete(e.data.key);
        this.idle.push(w);
        this.dispatch();
      };
      this.idle.push(w);
    }
  }
  get busy() {
    return this.idle.length < this.size;
  }
  private dispatch() {
    while (this.idle.length && this.queue.length) this.idle.pop()!.postMessage(this.queue.shift());
  }
  /** `first` puts it at the front of the line. */
  ask<R = MeshData>(order: Order, first = false): Promise<R> {
    const { promise, resolve } = Promise.withResolvers<R>();
    this.waiting.set(order.key, resolve);
    if (first) this.queue.unshift(order);
    else this.queue.push(order);
    this.dispatch();
    return promise;
  }
  hurry(key: string) {
    const i = this.queue.findIndex((o) => o.key === key);
    if (i > 0) this.queue.unshift(...this.queue.splice(i, 1));
  }
}
