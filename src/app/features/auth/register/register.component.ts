import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

// Vérifie que les deux mots de passe sont identiques
const sameAsPassword = (g: AbstractControl): ValidationErrors | null =>
  g.get('password')?.value === g.get('confirm')?.value ? null : { mismatch: true };

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html'
})
export class RegisterComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);

  countries = ['Tunisie', 'France', 'Algérie', 'Maroc', 'Belgique', 'Suisse', 'Canada', 'Sénégal', 'Côte d’Ivoire'];
  plan = signal<'standard' | 'premium'>('standard');
  submitted = signal(false);
  duplicate = signal(false);

  form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    org: ['', Validators.required],
    country: ['Tunisie', Validators.required],
    password: ['', [Validators.required, Validators.minLength(10)]],
    confirm: ['', Validators.required]
  }, { validators: sameAsPassword });

  bad(c: 'name' | 'email' | 'org' | 'password' | 'confirm') {
    return this.submitted() && this.form.controls[c].invalid;
  }

  get mismatch() {
    return this.submitted() && this.form.hasError('mismatch') && !!this.form.controls.confirm.value;
  }

  submit() {
    this.submitted.set(true);
    this.duplicate.set(false);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    if (this.auth.emailExists(v.email)) { this.duplicate.set(true); return; }
    this.auth.register({
      name: v.name.trim(), email: v.email.trim(), org: v.org.trim(),
      country: v.country, password: v.password, plan: this.plan()
    });
    this.router.navigateByUrl('/identite');
  }
}