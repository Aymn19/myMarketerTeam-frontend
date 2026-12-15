import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IdentitePageComponent } from './identite-page.component';

describe('IdentitePageComponent', () => {
  let component: IdentitePageComponent;
  let fixture: ComponentFixture<IdentitePageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IdentitePageComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(IdentitePageComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
