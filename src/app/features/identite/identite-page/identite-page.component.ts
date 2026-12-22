import { Component, signal } from '@angular/core';
import { TabOrgComponent } from '../tab-org/tab-org.component';
import { TabCoordComponent } from '../tab-coord/tab-coord.component';
import { TabBrandComponent } from '../tab-brand/tab-brand.component';
import { TabQuestComponent } from '../tab-quest/tab-quest.component';
import { TabIaComponent } from '../tab-ia/tab-ia.component';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';

type Tab = 'org' | 'coord' | 'brand' | 'quest' | 'ia';

@Component({
  selector: 'app-identite-page',
  imports: [EntetePageComponent, TabOrgComponent, TabCoordComponent, TabBrandComponent, TabQuestComponent, TabIaComponent],
  template: `
    <app-entete-page titre="Identité de marque" [intro]="subs[tab()]" />

    <div class="tabs">
      @for (t of tabs; track t.key) {
        <button type="button" class="tab" [class.on]="t.key === tab()" (click)="tab.set(t.key)">{{ t.label }}</button>
      }
    </div>

    @switch (tab()) {
      @case ('org')   { <app-tab-org /> }
      @case ('coord') { <app-tab-coord /> }
      @case ('brand') { <app-tab-brand /> }
      @case ('quest') { <app-tab-quest (finished)="tab.set('ia')" /> }
      @case ('ia')    { <app-tab-ia /> }
    }`
})
export class IdentitePageComponent {
  tab = signal<Tab>('org');

  tabs: { key: Tab; label: string }[] = [
    { key: 'org', label: 'Organisation' },
    { key: 'coord', label: 'Coordonnées' },
    { key: 'brand', label: 'Identité de marque' },
    { key: 'quest', label: 'Questionnaire' },
    { key: 'ia', label: 'Propositions IA' }
  ];

  subs: Record<Tab, string> = {
    org: 'Une identité claire pour guider votre équipe IA.',
    coord: 'Tous les points de contact de votre entreprise.',
    brand: 'Les repères que vos agents utilisent au quotidien.',
    quest: 'Votre expertise nourrit les recommandations de votre équipe IA.',
    ia: 'Comparez les pistes proposées, puis gardez la main sur le choix final.'
  };
}