import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { StrategySceneComponent } from '../../../shared/strategy-scene/strategy-scene.component';

@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, StrategySceneComponent],
  template: `
    <div class="auth-split">
      <aside class="auth-hero">
        <span class="hero-brand">myMarketerTeam</span>
        <h2>Votre stratégie marketing, en mouvement.</h2>
        <p>Pilotez campagnes, contenus et performances avec une équipe IA à vos côtés.</p>
        <app-strategy-scene class="hero-3d" />
      </aside>
      <div class="auth-wrap"><router-outlet /></div>
    </div>`
})
export class AuthLayoutComponent {}