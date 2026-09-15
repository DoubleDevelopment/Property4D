import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  FeasibilityInputs, calculate, defaultInputs, estimateBondCosts, estimateTransferFees, TRANSFER_DUTY_YEAR
} from './feasibility.model';

type NumericKey = keyof FeasibilityInputs;

@Component({
  selector: 'app-feasibility',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './feasibility.component.html',
  styleUrl: './feasibility.component.scss'
})
export class FeasibilityComponent {
  private readonly route = inject(ActivatedRoute);

  readonly dutyYear = TRANSFER_DUTY_YEAR;
  readonly inputs = signal<FeasibilityInputs>(this.initialInputs());
  readonly result = computed(() => calculate(this.inputs()));
  readonly exit = computed(() => { const p = this.result().projection; return p[p.length - 1] ?? { equity: 0, cumulativeCashflow: 0 }; });

  readonly verdict = computed(() => {
    const r = this.result();
    if (r.monthlyCashflow >= 0 && r.netYieldPct >= this.inputs().interestRatePct * 0.6) return { tone: 'good', label: 'Self-funding' };
    if (r.monthlyCashflow >= -1500) return { tone: 'ok', label: 'Near break-even' };
    return { tone: 'warn', label: 'Needs top-up' };
  });

  /** Points for the projection chart, normalised to a 100x40 viewBox. */
  readonly chart = computed(() => {
    const p = this.result().projection;
    if (!p.length) return { value: '', loan: '', equity: '', max: 0, years: [] as number[] };
    const max = Math.max(...p.map(y => y.propertyValue)) || 1;
    const x = (i: number) => (i / Math.max(1, p.length - 1)) * 100;
    const y = (v: number) => 40 - (v / max) * 36;
    const line = (pick: (row: (typeof p)[number]) => number) =>
      p.map((row, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(2)} ${y(pick(row)).toFixed(2)}`).join(' ');
    return {
      value: line(r => r.propertyValue),
      loan: line(r => r.loanBalance),
      equity: line(r => r.equity),
      max,
      years: p.map(r => r.year)
    };
  });

  private initialInputs(): FeasibilityInputs {
    const q = this.route.snapshot.queryParamMap;
    const price = Number(q.get('price'));
    return defaultInputs(price > 0 ? price : undefined);
  }

  set(key: NumericKey, raw: string | number): void {
    const value = typeof raw === 'number' ? raw : Number(String(raw).replace(/[^\d.-]/g, ''));
    if (Number.isNaN(value)) return;
    this.inputs.update(cur => {
      const next = { ...cur, [key]: value };
      // Keep the cost estimates tracking price/deposit unless the user has
      // deliberately typed their own figure for them.
      if (key === 'purchasePrice' || key === 'depositPct') {
        const loan = next.purchasePrice * (1 - next.depositPct / 100);
        if (cur.transferFees === estimateTransferFees(cur.purchasePrice)) next.transferFees = estimateTransferFees(next.purchasePrice);
        if (cur.bondCosts === estimateBondCosts(cur.purchasePrice * (1 - cur.depositPct / 100))) next.bondCosts = estimateBondCosts(loan);
      }
      return next;
    });
  }

  reset(): void {
    this.inputs.set(this.initialInputs());
  }

  zar(v: number, decimals = 0): string {
    return 'R' + v.toLocaleString('en-ZA', { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
  }

  pct(v: number): string {
    return v.toFixed(1) + '%';
  }
}
