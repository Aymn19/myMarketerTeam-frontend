import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BrandService } from '../../../core/services/brand.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-tab-org',
  imports: [ReactiveFormsModule],
  templateUrl: './tab-org.component.html'
})
export class TabOrgComponent {
  private fb = inject(FormBuilder);
  private brand = inject(BrandService);
  private toast = inject(ToastService);

  submitted = signal(false);

  form = this.fb.nonNullable.group({
    nom: [this.brand.org().nom, Validators.required],
    raison: [this.brand.org().raison, Validators.required],
    secteur: [this.brand.org().secteur, Validators.required],
    taille: [this.brand.org().taille],
    siret: [this.brand.org().siret],
    desc: [this.brand.org().desc]
  });

  bad(c: 'nom' | 'raison' | 'secteur') {
    return this.submitted() && this.form.controls[c].invalid;
  }

  cancel() {
    this.form.reset(this.brand.org());
    this.submitted.set(false);
  }

  save() {
    this.submitted.set(true);
    if (this.form.invalid) return;
    this.brand.org.set(this.form.getRawValue());
    this.toast.show('Informations de l’organisation enregistrées.');
  }
}