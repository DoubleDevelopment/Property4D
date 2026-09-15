/**
 * Property investment feasibility maths for the South African market.
 * Pure functions so the component stays a thin signal wrapper and the numbers
 * are unit-testable.
 */

export interface FeasibilityInputs {
  purchasePrice: number;
  depositPct: number;
  interestRatePct: number;
  termYears: number;
  transferFees: number;
  bondCosts: number;
  monthlyRent: number;
  vacancyPct: number;
  monthlyLevies: number;
  monthlyRates: number;
  monthlyInsurance: number;
  maintenancePct: number;
  managementPct: number;
  appreciationPct: number;
  rentGrowthPct: number;
  holdYears: number;
}

export interface ProjectionYear {
  year: number;
  propertyValue: number;
  loanBalance: number;
  equity: number;
  annualRent: number;
  annualCashflow: number;
  cumulativeCashflow: number;
}

export interface FeasibilityResult {
  deposit: number;
  loanAmount: number;
  monthlyRepayment: number;
  transferDuty: number;
  upfrontCash: number;
  effectiveMonthlyRent: number;
  monthlyExpenses: number;
  monthlyCashflow: number;
  grossYieldPct: number;
  netYieldPct: number;
  cashOnCashPct: number;
  breakEvenRent: number;
  projection: ProjectionYear[];
  totalReturn: number;
  totalReturnPct: number;
  annualisedReturnPct: number;
}

/**
 * SARS transfer duty, natural persons and companies alike, for property
 * acquired on or after 1 March 2025 (2025/26 tax year). Update the brackets
 * when the Budget changes them.
 */
export const TRANSFER_DUTY_YEAR = '2025/26';

export function transferDuty(price: number): number {
  if (price <= 1_210_000) return 0;
  if (price <= 1_663_800) return (price - 1_210_000) * 0.03;
  if (price <= 2_329_300) return 13_614 + (price - 1_663_800) * 0.06;
  if (price <= 2_994_800) return 53_544 + (price - 2_329_300) * 0.08;
  if (price <= 13_310_000) return 106_784 + (price - 2_994_800) * 0.11;
  return 1_241_456 + (price - 13_310_000) * 0.13;
}

/** Rough conveyancing-fee estimate (incl. VAT and disbursements); editable in the UI. */
export function estimateTransferFees(price: number): number {
  return Math.round(Math.min(120_000, 6_500 + price * 0.011));
}

/** Rough bond-registration estimate (attorney + deeds office); editable in the UI. */
export function estimateBondCosts(loan: number): number {
  return loan <= 0 ? 0 : Math.round(Math.min(90_000, 5_500 + loan * 0.0095));
}

export function monthlyRepayment(loan: number, annualRatePct: number, years: number): number {
  if (loan <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  const n = years * 12;
  if (r === 0) return loan / n;
  return (loan * r) / (1 - Math.pow(1 + r, -n));
}

export function loanBalanceAfter(loan: number, annualRatePct: number, years: number, monthsElapsed: number): number {
  if (loan <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  const n = years * 12;
  const m = Math.min(monthsElapsed, n);
  if (r === 0) return Math.max(0, loan - (loan / n) * m);
  const pmt = monthlyRepayment(loan, annualRatePct, years);
  return Math.max(0, loan * Math.pow(1 + r, m) - pmt * ((Math.pow(1 + r, m) - 1) / r));
}

export function defaultInputs(price = 2_500_000): FeasibilityInputs {
  const loan = price * 0.9;
  return {
    purchasePrice: price,
    depositPct: 10,
    interestRatePct: 11.0,
    termYears: 20,
    transferFees: estimateTransferFees(price),
    bondCosts: estimateBondCosts(loan),
    monthlyRent: Math.round(price * 0.0072 / 100) * 100,
    vacancyPct: 5,
    monthlyLevies: 1_500,
    monthlyRates: Math.round(price * 0.0005),
    monthlyInsurance: 400,
    maintenancePct: 5,
    managementPct: 8,
    appreciationPct: 5,
    rentGrowthPct: 5,
    holdYears: 10
  };
}

export function calculate(i: FeasibilityInputs): FeasibilityResult {
  const deposit = i.purchasePrice * (i.depositPct / 100);
  const loanAmount = Math.max(0, i.purchasePrice - deposit);
  const repayment = monthlyRepayment(loanAmount, i.interestRatePct, i.termYears);
  const duty = transferDuty(i.purchasePrice);
  const upfrontCash = deposit + duty + i.transferFees + i.bondCosts;

  const effectiveRent = i.monthlyRent * (1 - i.vacancyPct / 100);
  const variableCosts = i.monthlyRent * ((i.maintenancePct + i.managementPct) / 100);
  const monthlyExpenses = i.monthlyLevies + i.monthlyRates + i.monthlyInsurance + variableCosts;
  const monthlyCashflow = effectiveRent - monthlyExpenses - repayment;

  const grossYieldPct = i.purchasePrice > 0 ? (i.monthlyRent * 12) / i.purchasePrice * 100 : 0;
  const netYieldPct = i.purchasePrice > 0 ? ((effectiveRent - monthlyExpenses) * 12) / i.purchasePrice * 100 : 0;
  const cashOnCashPct = upfrontCash > 0 ? (monthlyCashflow * 12) / upfrontCash * 100 : 0;

  // Rent at which cashflow is exactly zero, accounting for vacancy and the
  // rent-linked cost percentages.
  const rentFactor = (1 - i.vacancyPct / 100) - (i.maintenancePct + i.managementPct) / 100;
  const fixedCosts = i.monthlyLevies + i.monthlyRates + i.monthlyInsurance + repayment;
  const breakEvenRent = rentFactor > 0 ? fixedCosts / rentFactor : 0;

  const projection: ProjectionYear[] = [];
  let cumulative = 0;
  for (let y = 1; y <= i.holdYears; y++) {
    const growth = Math.pow(1 + i.appreciationPct / 100, y);
    const rentGrowth = Math.pow(1 + i.rentGrowthPct / 100, y - 1);
    const value = i.purchasePrice * growth;
    const balance = loanBalanceAfter(loanAmount, i.interestRatePct, i.termYears, y * 12);
    const yearRent = i.monthlyRent * rentGrowth * 12 * (1 - i.vacancyPct / 100);
    const yearVariable = i.monthlyRent * rentGrowth * 12 * ((i.maintenancePct + i.managementPct) / 100);
    const yearFixed = (i.monthlyLevies + i.monthlyRates + i.monthlyInsurance) * 12 * Math.pow(1.05, y - 1);
    const yearCashflow = yearRent - yearVariable - yearFixed - repayment * 12;
    cumulative += yearCashflow;
    projection.push({
      year: y,
      propertyValue: value,
      loanBalance: balance,
      equity: value - balance,
      annualRent: yearRent,
      annualCashflow: yearCashflow,
      cumulativeCashflow: cumulative
    });
  }

  const last = projection[projection.length - 1];
  const totalReturn = last ? (last.equity - upfrontCash) + last.cumulativeCashflow : 0;
  const totalReturnPct = upfrontCash > 0 ? totalReturn / upfrontCash * 100 : 0;
  const annualisedReturnPct = upfrontCash > 0 && i.holdYears > 0
    ? (Math.pow((upfrontCash + totalReturn) / upfrontCash, 1 / i.holdYears) - 1) * 100
    : 0;

  return {
    deposit, loanAmount, monthlyRepayment: repayment, transferDuty: duty, upfrontCash,
    effectiveMonthlyRent: effectiveRent, monthlyExpenses, monthlyCashflow,
    grossYieldPct, netYieldPct, cashOnCashPct, breakEvenRent,
    projection, totalReturn, totalReturnPct, annualisedReturnPct
  };
}
