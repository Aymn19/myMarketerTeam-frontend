import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ConsoPageComponent } from './conso-page.component';

describe('ConsoPageComponent', () => {
  let component: ConsoPageComponent;
  let fixture: ComponentFixture<ConsoPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConsoPageComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ConsoPageComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
