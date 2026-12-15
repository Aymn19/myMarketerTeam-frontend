import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TabCoordComponent } from './tab-coord.component';

describe('TabCoordComponent', () => {
  let component: TabCoordComponent;
  let fixture: ComponentFixture<TabCoordComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TabCoordComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TabCoordComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
