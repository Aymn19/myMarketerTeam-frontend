import { Component, computed, inject, output, signal } from '@angular/core';
import { BrandService } from '../../../core/services/brand.service';
import { ToastService } from '../../../core/services/toast.service';

interface Question { t: string; d: string; tip: string; }

@Component({
  selector: 'app-tab-quest',
  templateUrl: './tab-quest.component.html'
})
export class TabQuestComponent {
  private brand = inject(BrandService);
  private toast = inject(ToastService);

  finished = output<void>();

  // Seule la question 2 est rédigée dans le design ; les autres sont à définir.
  questions: Question[] = [
    { t: 'Question 1 (texte à définir)', d: '', tip: '' },
    { t: 'À qui votre marque s’adresse-t-elle ?',
      d: 'Décrivez votre clientèle idéale : son activité, ses besoins et les difficultés que vous l’aidez à résoudre.',
      tip: 'Pensez à une personne que vous accompagnez déjà : qu’attend-elle vraiment de votre entreprise ?' },
    { t: 'Question 3 (texte à définir)', d: '', tip: '' },
    { t: 'Question 4 (texte à définir)', d: '', tip: '' },
    { t: 'Question 5 (texte à définir)', d: '', tip: '' }
  ];

  qi = signal(1);
  q = computed(() => this.questions[this.qi()]);
  pct = computed(() => Math.round(this.qi() / this.questions.length * 100));
  isLast = computed(() => this.qi() === this.questions.length - 1);
  total = this.questions.length;

  answer = computed(() => this.brand.answers()[this.qi()]);

  onInput(ev: Event) {
    const value = (ev.target as HTMLTextAreaElement).value;
    this.brand.answers.update(a => a.map((x, i) => i === this.qi() ? value : x));
  }

  prev() { this.qi.update(i => Math.max(0, i - 1)); }

  next() {
    if (this.isLast()) {
      this.toast.show('Questionnaire terminé. Vos réponses sont enregistrées.');
      this.finished.emit();
    } else {
      this.qi.update(i => i + 1);
    }
  }
}