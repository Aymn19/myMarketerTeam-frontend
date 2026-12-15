import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast',
  template: `@if (t.message(); as m) { <div class="toast">{{ m }}</div> }`
})
export class ToastComponent {
  t = inject(ToastService);
}