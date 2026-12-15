import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CollabFormComponent } from './collab-form.component';

describe('CollabFormComponent', () => {
  let component: CollabFormComponent;
  let fixture: ComponentFixture<CollabFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CollabFormComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CollabFormComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
