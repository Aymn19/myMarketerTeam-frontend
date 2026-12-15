import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DOMAINS, Domain, LEVELS, Level, MODELS, TITLES, makeLevels } from '../../../core/models/collaborateur.model';
import { MembersService } from '../../../core/services/members.service';

@Component({
  selector: 'app-collab-form',
  imports: [ReactiveFormsModule],
  templateUrl: './collab-form.component.html'
})
export class CollabFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private ms = inject(MembersService);

  id = input<number | null>(null);
  done = output<void>();

  DOMAINS = DOMAINS;
  LEVELS = LEVELS;
  TITLES = TITLES;
  MODELS = MODELS;
  modelKeys = Object.keys(MODELS);
  menuOpen = signal(false);
  submitted = signal(false);

  form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    title: [''],
    levels: this.fb.nonNullable.control(
      makeLevels({ 'Demandes marketing': 'Consultation', Contenus: 'Consultation', Campagnes: 'Consultation' }))
  });

  ngOnInit() {
    const id = this.id();
    const m = id ? this.ms.get(id) : null;
    if (m) this.form.patchValue({ name: m.name, email: m.email, title: m.title, levels: { ...m.levels } });
  }

  get isEdit() { return this.id() !== null; }

  invalid(c: 'name' | 'email') {
    return this.submitted() && this.form.controls[c].invalid;
  }

  setLevel(d: Domain, l: Level) {
    this.form.controls.levels.setValue({ ...this.form.controls.levels.value, [d]: l });
  }

  setTitle(t: string) { this.form.controls.title.setValue(t); }

  applyModel(k: string) {
    this.form.controls.levels.setValue(makeLevels(MODELS[k].set));
    this.menuOpen.set(false);
  }

  save() {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const data = { name: v.name.trim(), email: v.email.trim(), title: v.title.trim() || '—', levels: v.levels };
    const id = this.id();
    id !== null ? this.ms.update(id, data) : this.ms.add(data);
    this.done.emit();
  }
}