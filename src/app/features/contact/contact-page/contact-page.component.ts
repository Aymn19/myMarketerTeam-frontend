import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastService } from '../../../core/services/toast.service';
import { EntetePageComponent } from '../../../shared/entete-page/entete-page.component';

@Component({
  selector: 'app-contact-page',
  imports: [ReactiveFormsModule, EntetePageComponent],
  templateUrl: './contact-page.component.html'
})
export class ContactPageComponent {
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);

  submitted = signal(false);
  fileName = signal('');

  form = this.fb.nonNullable.group({
    email: ['camille@atelier-nova.example', [Validators.required, Validators.email]],
    objet: ['', Validators.required],
    msg: ['', Validators.required]
  });

  // Affiche l'erreur seulement après une tentative d'envoi
  bad(c: 'email' | 'objet' | 'msg') {
    return this.submitted() && this.form.controls[c].invalid;
  }

  onFile(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      this.toast.show('La pièce jointe dépasse 10 Mo.');
      return;
    }
    this.fileName.set(file.name);
  }

  send() {
    this.submitted.set(true);
    if (this.form.invalid) return;

    this.toast.show('Message envoyé à l’équipe plateforme.');
    const email = this.form.controls.email.value;
    this.form.reset({ email, objet: '', msg: '' });
    this.fileName.set('');
    this.submitted.set(false);
  }
}