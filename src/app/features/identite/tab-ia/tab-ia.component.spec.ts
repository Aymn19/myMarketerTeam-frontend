import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TabIaComponent } from './tab-ia.component';

describe('TabIaComponent', () => {
  let component: TabIaComponent;
  let fixture: ComponentFixture<TabIaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TabIaComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TabIaComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
