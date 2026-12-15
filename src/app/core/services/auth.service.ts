import { Injectable, computed, inject, signal } from '@angular/core';
import { PlanService } from './plan.service';

export interface Account {
  name: string;
  email: string;
  org: string;
  country: string;
  password: string;
  plan: 'standard' | 'premium';
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private plans = inject(PlanService);

  private accounts = signal<Account[]>([
    { name: 'Camille Laurent', email: 'camille@atelier-nova.example', org: 'Atelier Nova',
      country: 'France', password: 'motdepasse123', plan: 'premium' }
  ]);

  current = signal<Account | null>(null);
  isLoggedIn = computed(() => this.current() !== null);

  login(email: string, password: string): boolean {
    const acc = this.accounts().find(
      a => a.email.toLowerCase() === email.trim().toLowerCase() && a.password === password);
    if (!acc) return false;
    this.current.set(acc);
    this.plans.plan.set(acc.plan);
    return true;
  }

  emailExists(email: string) {
    return this.accounts().some(a => a.email.toLowerCase() === email.trim().toLowerCase());
  }

  register(acc: Account) {
    this.accounts.update(l => [...l, acc]);
    this.current.set(acc);
    this.plans.plan.set(acc.plan);
  }

  logout() {
    this.current.set(null);
  }
}