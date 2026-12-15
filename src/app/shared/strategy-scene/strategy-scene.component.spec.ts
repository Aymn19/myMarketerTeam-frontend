import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StrategySceneComponent } from './strategy-scene.component';

describe('StrategySceneComponent', () => {
  let component: StrategySceneComponent;
  let fixture: ComponentFixture<StrategySceneComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StrategySceneComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(StrategySceneComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
