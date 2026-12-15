import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TabQuestComponent } from './tab-quest.component';

describe('TabQuestComponent', () => {
  let component: TabQuestComponent;
  let fixture: ComponentFixture<TabQuestComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TabQuestComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TabQuestComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
