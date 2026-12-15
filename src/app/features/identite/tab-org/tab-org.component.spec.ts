import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TabOrgComponent } from './tab-org.component';

describe('TabOrgComponent', () => {
  let component: TabOrgComponent;
  let fixture: ComponentFixture<TabOrgComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TabOrgComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TabOrgComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
