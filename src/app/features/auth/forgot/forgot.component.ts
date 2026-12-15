import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-forgot',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './forgot.component.html'
})
export class ForgotComponent {
  private fb = inject(FormBuilder);

  submitted = signal(false);
  sent = signal(false);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]]
  });

  get bad() {
    return this.submitted() && this.form.controls.email.invalid;
  }

  submit() {
    this.submitted.set(true);
    if (this.form.invalid) return;
    this.sent.set(true);   // mode démo : aucun e-mail réel n'est envoyé
  }
}