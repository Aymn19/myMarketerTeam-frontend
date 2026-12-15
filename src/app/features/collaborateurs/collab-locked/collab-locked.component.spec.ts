import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CollabLockedComponent } from './collab-locked.component';

describe('CollabLockedComponent', () => {
  let component: CollabLockedComponent;
  let fixture: ComponentFixture<CollabLockedComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CollabLockedComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CollabLockedComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
