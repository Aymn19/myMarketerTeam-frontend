import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TabBrandComponent } from './tab-brand.component';

describe('TabBrandComponent', () => {
  let component: TabBrandComponent;
  let fixture: ComponentFixture<TabBrandComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TabBrandComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TabBrandComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
