import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { lireErreur } from '../../../core/api/api';
import { interfaceComplete } from '../../../core/api/interface-complete';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html'
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);

  submitted = signal(false);
  busy = signal(false);
  error = signal('');

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  bad(c: 'email' | 'password') {
    return this.submitted() && this.form.controls[c].invalid;
  }

  async submit() {
    this.submitted.set(true);
    this.error.set('');
    if (this.form.invalid || this.busy()) return;
    const { email, password } = this.form.getRawValue();
    this.busy.set(true);
    try {
      const profil = await this.auth.login(email, password);
      if (profil && !profil.organisation_id) {
        // Étape 2 de l'inscription (création de l'entreprise) : pas encore reprise ici.
        location.href = interfaceComplete('/entreprise');
        return;
      }
      await this.router.navigateByUrl('/conversation');
    } catch (e) {
      this.error.set(lireErreur(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
