import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthLayoutComponent } from './auth-layout.component';
import { StrategySceneComponent } from '../../../shared/strategy-scene/strategy-scene.component';
import { Component } from '@angular/core';

@Component({ selector: 'app-strategy-scene', template: '' })
class SceneFactice {}

describe('AuthLayoutComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AuthLayoutComponent], providers: [provideRouter([])] })
      .overrideComponent(AuthLayoutComponent, { remove: { imports: [StrategySceneComponent] }, add: { imports: [SceneFactice] } });
  });

  it('garde exactement le texte d’origine, mot pour mot', () => {
    const f = TestBed.createComponent(AuthLayoutComponent);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('h2')!.textContent).toBe('Votre stratégie marketing, en mouvement.');
    expect(el.querySelector('p')!.textContent)
      .toBe('Pilotez campagnes, contenus et performances avec une équipe IA à vos côtés.');
  });

  it('met en lumière « stratégie marketing » et « mouvement »', () => {
    const f = TestBed.createComponent(AuthLayoutComponent);
    f.detectChanges();
    const mots = [...f.nativeElement.querySelectorAll('h2 .lumiere')].map((e: Element) => e.textContent);
    expect(mots).toEqual(['stratégie', 'marketing,', 'mouvement.']);
  });
});
