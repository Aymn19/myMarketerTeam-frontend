import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RestoPageComponent } from './resto-page.component';

describe('RestoPageComponent', () => {
  let component: RestoPageComponent;
  let fixture: ComponentFixture<RestoPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RestoPageComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(RestoPageComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
