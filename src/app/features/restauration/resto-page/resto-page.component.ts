import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastService } from '../../../core/services/toast.service';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';

interface Backup { d: string; n: string; }

@Component({
  selector: 'app-resto-page',
  imports: [ReactiveFormsModule, EntetePageComponent],
  templateUrl: './resto-page.component.html'
})
export class RestoPageComponent {
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);

  readonly STEPS = [
    'Signaler un problème grave',
    'Demander une restauration',
    'Choisir un point de restauration',
    'Confirmer'
  ];

  readonly BACKUPS: Backup[] = [
    { d: '21 novembre 2026 · 08:30', n: 'Point recommandé · avant l’incident' },
    { d: '20 novembre 2026 · 23:00', n: 'Sauvegarde automatique' },
    { d: '19 novembre 2026 · 23:00', n: 'Sauvegarde automatique' }
  ];

  step = signal(1);
  backup = signal(0);
  confirm = signal(false);
  submitted = signal(false);

  form = this.fb.nonNullable.group({
    type: ['Suppression accidentelle de contenus', Validators.required],
    date: ['21 novembre 2026 · 09:15', Validators.required],
    desc: [
      'Plusieurs contenus ont été supprimés après une mauvaise manipulation. Nous souhaitons retrouver l’état de notre espace avant cet incident.',
      Validators.required
    ]
  });

  // Date sans l'année : « 21 novembre à 09:15 »
  shortDate = computed(() => this.form.controls.date.value.replace(/\s\d{4}/, '').replace(' · ', ' à '));
  longDate = computed(() => this.form.controls.date.value.replace(' · ', ' à '));
  firstSentence = computed(() => this.form.controls.desc.value.split('. ')[0].replace(/\.$/, '') + '.');

  summary = computed(() => [
    ['Entreprise', 'Atelier Nova'],
    ['Problème signalé', this.form.controls.type.value],
    ['Incident', this.form.controls.date.value],
    ['Point de restauration choisi', this.BACKUPS[this.backup()].d],
    ['Demande effectuée par', 'Camille Laurent · Administratrice']
  ]);

  stepClass(n: number) {
    return n < this.step() ? 'done' : n === this.step() ? 'now' : '';
  }

  stepLabel(n: number) {
    if (n < this.step()) return '✓  Terminé';
    return `0${n}  ${n === this.step() ? 'En cours' : 'À venir'}`;
  }

  bad(c: 'type' | 'date' | 'desc') {
    return this.submitted() && this.form.controls[c].invalid;
  }

  backLabel = computed(() => this.step() === 1 ? 'Annuler' : 'Précédent');
  nextLabel = computed(() =>
    ['Signaler et continuer', 'Demander une restauration', 'Choisir ce point', 'Confirmer la demande'][this.step() - 1]);

  back() {
    if (this.step() === 1) this.reset();
    else this.step.update(s => s - 1);
  }

  next() {
    if (this.step() === 1) {
      this.submitted.set(true);
      if (this.form.invalid) return;
    }
    if (this.step() === 4) {
      this.toast.show('Demande de restauration transmise à la plateforme.');
      this.reset();
      return;
    }
    this.step.update(s => s + 1);
  }

  reset() {
    this.step.set(1);
    this.backup.set(0);
    this.confirm.set(false);
    this.submitted.set(false);
    this.form.reset();
  }
}