import { Injectable, signal } from '@angular/core';

export interface ConfirmConfig {
  kicker: string; kickerColor: string; title: string; body: string;
  note: string; noteBg: string; noteColor: string;
  confirmLabel: string; confirmClass: string; onConfirm: () => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  config = signal<ConfirmConfig | null>(null);

  open(c: ConfirmConfig) { this.config.set(c); }
  close() { this.config.set(null); }
  accept() { this.config()?.onConfirm(); this.close(); }
}