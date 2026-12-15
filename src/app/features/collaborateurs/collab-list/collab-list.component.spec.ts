import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CollabListComponent } from './collab-list.component';

describe('CollabListComponent', () => {
  let component: CollabListComponent;
  let fixture: ComponentFixture<CollabListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CollabListComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CollabListComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
