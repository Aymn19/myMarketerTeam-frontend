import { Injectable, computed, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class PlanService {
  plan = signal<'premium' | 'standard'>('premium');
  isPremium = computed(() => this.plan() === 'premium');
  label = computed(() => this.isPremium() ? 'Premium' : 'Standard');
}