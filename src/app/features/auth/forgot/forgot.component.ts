import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, lireErreur } from '../../../core/api/api';

@Component({
  selector: 'app-forgot',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './forgot.component.html'
})
export class ForgotComponent {
  private fb = inject(FormBuilder);
  private api = inject(Api);

  submitted = signal(false);
  sent = signal(false);
  busy = signal(false);
  error = signal('');

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]]
  });

  get bad() {
    return this.submitted() && this.form.controls.email.invalid;
  }

  async submit() {
    this.submitted.set(true);
    this.error.set('');
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    try {
      await this.api.post('/auth/mot-de-passe-oublie', { email: this.form.controls.email.value.trim() });
      this.sent.set(true);
    } catch (e) {
      this.error.set(lireErreur(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}