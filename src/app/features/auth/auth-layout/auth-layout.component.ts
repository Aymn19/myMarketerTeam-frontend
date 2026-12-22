import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { StrategySceneComponent } from '../../../shared/strategy-scene/strategy-scene.component';

interface Mot {
  texte: string;
  /** Mot mis en lumière (« stratégie marketing », « mouvement »). */
  lumiere?: boolean;
}

/** Texte exact du panneau, découpé en mots pour l'animation (aucun mot ajouté ni retiré). */
const TITRE: Mot[] = [
  { texte: 'Votre' },
  { texte: 'stratégie', lumiere: true },
  { texte: 'marketing,', lumiere: true },
  { texte: 'en' },
  { texte: 'mouvement.', lumiere: true },
];
const SOUS_TITRE = 'Pilotez campagnes, contenus et performances avec une équipe IA à vos côtés.'.split(' ');

@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, StrategySceneComponent],
  template: `
    <div class="auth-split">
      <aside class="auth-hero">
        <img class="hero-logo" src="/logos/logo-clair-slogan.png" alt="myMarketerTeam, une équipe marketing à votre service" width="360" height="81">
        <h2 class="anim-titre">@for (m of titre; track $index) {<span class="mot" [class.lumiere]="m.lumiere" [style.--i]="$index">{{ m.texte }}</span>{{ $last ? '' : ' ' }}}</h2>
        <p class="anim-sous-titre">@for (m of sousTitre; track $index) {<span class="mot" [style.--i]="$index">{{ m }}</span>{{ $last ? '' : ' ' }}}</p>
        <app-strategy-scene class="hero-3d" />
      </aside>
      <div class="auth-wrap"><router-outlet /></div>
    </div>`,
  styles: `
    /* Motion design du panneau, environ 4,5 s :
       titre mot par mot (0,2 à 1,4 s), lueur bleu-cyan sur les mots clés (1,5 à 2,7 s),
       sous-titre mot par mot (2,0 à 4,2 s). */
    .anim-titre { position: relative; isolation: isolate; }
    .anim-titre::before {
      /* Halo très doux derrière le titre, qui s'allume avec la mise en lumière. */
      content: ''; position: absolute; inset: -24px -32px; z-index: -1; pointer-events: none;
      background: radial-gradient(60% 70% at 35% 55%, rgba(56, 189, 248, .16), rgba(99, 102, 241, .08) 45%, transparent 75%);
      opacity: 0; animation: halo 1.6s ease-out 1.4s forwards;
    }
    .mot { display: inline-block; opacity: 0; will-change: transform, opacity, filter; }
    .anim-titre .mot {
      transform: translateY(18px); filter: blur(6px);
      animation: apparition .7s cubic-bezier(.22, 1, .36, 1) calc(.2s + var(--i) * .12s) forwards;
    }
    .anim-titre .mot.lumiere {
      animation:
        apparition .7s cubic-bezier(.22, 1, .36, 1) calc(.2s + var(--i) * .12s) forwards,
        lumiere 1.2s ease-in-out calc(1.5s + var(--i) * .08s) forwards;
    }
    .anim-sous-titre .mot {
      transform: translateY(8px);
      animation: apparition-douce .6s ease-out calc(2s + var(--i) * .14s) forwards;
    }
    @keyframes apparition { to { opacity: 1; transform: none; filter: none; } }
    @keyframes apparition-douce { to { opacity: 1; transform: none; } }
    @keyframes lumiere {
      0%   { text-shadow: none; }
      45%  { text-shadow: 0 0 18px rgba(56, 189, 248, .85), 0 0 36px rgba(99, 102, 241, .55); color: #e0f7ff; }
      100% { text-shadow: 0 0 12px rgba(56, 189, 248, .35); color: #fff; }
    }
    @keyframes halo { to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) {
      .mot, .anim-titre .mot, .anim-titre .mot.lumiere, .anim-sous-titre .mot {
        animation: none; opacity: 1; transform: none; filter: none;
      }
      .anim-titre .mot.lumiere { text-shadow: 0 0 12px rgba(56, 189, 248, .35); }
      .anim-titre::before { animation: none; opacity: 1; }
    }
  `
})
export class AuthLayoutComponent {
  titre = TITRE;
  sousTitre = SOUS_TITRE;
}
