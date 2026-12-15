import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { BrandService } from '../../../core/services/brand.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-tab-brand',
  imports: [ReactiveFormsModule],
  templateUrl: './tab-brand.component.html'
})
export class TabBrandComponent {
  private fb = inject(FormBuilder);
  brand = inject(BrandService);
  private toast = inject(ToastService);

  form = this.fb.nonNullable.group({
    regles: [this.brand.regles()],
    vision: [this.brand.vision()],
    valeurs: [this.brand.valeurs()],
    objectifs: [this.brand.objectifs()]
  });

  onLogo(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { this.toast.show('Le fichier dépasse 5 Mo.'); return; }
    this.brand.logoName.set(file.name);
    this.brand.logoUrl.set(URL.createObjectURL(file));
  }

  save() {
    const v = this.form.getRawValue();
    this.brand.regles.set(v.regles);
    this.brand.vision.set(v.vision);
    this.brand.valeurs.set(v.valeurs);
    this.brand.objectifs.set(v.objectifs);
    this.toast.show('Identité de marque enregistrée.');
  }
}