import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  viewChild
} from '@angular/core';
import { Chart, ChartData, ChartOptions, ChartType, registerables } from 'chart.js';

Chart.register(...registerables);
Chart.defaults.font.family = "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif";
Chart.defaults.font.size = 12;
Chart.defaults.color = '#667085';

@Component({
  selector: 'app-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:block;position:relative;width:100%' },
  template: `<div class="chart-box" [style.height.px]="height()"><canvas #cv></canvas></div>`,
  styles: [`.chart-box { position: relative; width: 100%; }`]
})
export class ChartComponent implements OnDestroy {
  readonly type = input.required<ChartType>();
  readonly data = input.required<ChartData>();
  readonly options = input<ChartOptions<any>>({});
  readonly height = input<number>(260);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private chart?: Chart;

  constructor() {
    effect(() => {
      const type = this.type();
      const data = this.data();
      const options = this.options();
      const el = this.canvas().nativeElement;

      this.chart?.destroy();
      this.chart = new Chart(el, {
        type,
        data: structuredClone(data),
        options: {
          responsive: true,
          maintainAspectRatio: false,
          ...options
        }
      });
    });
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }
}
