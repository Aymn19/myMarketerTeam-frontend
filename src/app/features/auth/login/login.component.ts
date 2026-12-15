import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
  failed = signal(false);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  bad(c: 'email' | 'password') {
    return this.submitted() && this.form.controls[c].invalid;
  }

  submit() {
    this.submitted.set(true);
    this.failed.set(false);
    if (this.form.invalid) return;
    const { email, password } = this.form.getRawValue();
    if (this.auth.login(email, password)) this.router.navigateByUrl('/identite');
    else this.failed.set(true);
  }
}