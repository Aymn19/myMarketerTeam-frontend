import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ToastService {
  message = signal<string | null>(null);
  private t?: ReturnType<typeof setTimeout>;

  show(msg: string) {
    this.message.set(msg);
    clearTimeout(this.t);
    this.t = setTimeout(() => this.message.set(null), 3200);
  }
}