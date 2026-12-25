/** Workers that build models and noise, and the queue in front of them. */
import type { MeshData } from "./kit.ts";

export class Crew {
  private idle: Worker[] = [];
  private queue: string[] = [];
  private size = 0;
  private waiting = new Map<string, (data: never) => void>();

  /** `script` is the text of the bundled worker, which keeps the game in one file. */
  constructor(script: string) {
    const url = URL.createObjectURL(new Blob([script], { type: "text/javascript" }));
    for (; this.size < Math.min(6, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)); this.size++) {
      const w = new Worker(url);
      w.onmessage = (e: MessageEvent<{ name: string; data: never }>) => {
        this.waiting.get(e.data.name)?.(e.data.data);
        this.waiting.delete(e.data.name);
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
  ask<R = MeshData>(name: string, first = false): Promise<R> {
    const { promise, resolve } = Promise.withResolvers<R>();
    this.waiting.set(name, resolve);
    if (first) this.queue.unshift(name);
    else this.queue.push(name);
    this.dispatch();
    return promise;
  }
  hurry(name: string) {
    const i = this.queue.indexOf(name);
    if (i > 0) this.queue.unshift(...this.queue.splice(i, 1));
  }
}
