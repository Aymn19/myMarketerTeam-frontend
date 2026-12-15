import { TestBed } from '@angular/core/testing';
import { ConfirmModalComponent } from './confirm-modal.component';

describe('ConfirmModalComponent', () => {
  it('should create', async () => {
    await TestBed.configureTestingModule({ imports: [ConfirmModalComponent] }).compileComponents();
    const fixture = TestBed.createComponent(ConfirmModalComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
