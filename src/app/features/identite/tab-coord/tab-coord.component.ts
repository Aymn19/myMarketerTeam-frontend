import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BrandService } from '../../../core/services/brand.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-tab-coord',
  imports: [ReactiveFormsModule],
  templateUrl: './tab-coord.component.html'
})
export class TabCoordComponent {
  private fb = inject(FormBuilder);
  private brand = inject(BrandService);
  private toast = inject(ToastService);

  submitted = signal(false);

  form = this.fb.nonNullable.group({
    adresse: [this.brand.coord().adresse, Validators.required],
    compl: [this.brand.coord().compl],
    cp: [this.brand.coord().cp, Validators.required],
    ville: [this.brand.coord().ville, Validators.required],
    pays: [this.brand.coord().pays, Validators.required],
    tel: [this.brand.coord().tel],
    email: [this.brand.coord().email, [Validators.required, Validators.email]],
    site: [this.brand.coord().site],
    linkedin: [this.brand.coord().linkedin],
    instagram: [this.brand.coord().instagram]
  });

  bad(c: 'adresse' | 'cp' | 'ville' | 'pays' | 'email') {
    return this.submitted() && this.form.controls[c].invalid;
  }

  cancel() {
    this.form.reset(this.brand.coord());
    this.submitted.set(false);
  }

  save() {
    this.submitted.set(true);
    if (this.form.invalid) return;
    this.brand.coord.set(this.form.getRawValue());
    this.toast.show('Coordonnées enregistrées.');
  }
}