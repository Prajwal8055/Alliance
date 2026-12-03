/** Pure Site Cost & Registration Calculation helpers. */

export type RegistrationCalcInput = {
  dimensionSqft: number;
  pricePerSqft: number;
  srPerSqft: number;
  amcPerSqft: number;
  amcYears: number;
  gstPercent: number;
  stampDutyPercent: number;
  khataTransfer: number;
  registrationExpenses: number;
  otherCharges: number;
};

export type RegistrationCalcResult = {
  bank: number;
  payment: number;
  totalPropertyCost: number;
  stampDuty: number;
  amcBase: number;
  amcGst: number;
  amcTotal: number;
  khataTransfer: number;
  registrationExpenses: number;
  otherCharges: number;
  totalRegistrationCharges: number;
  overallTotalCost: number;
};

function n(v: number) {
  return Number.isFinite(v) ? v : 0;
}

export function computeRegistrationCalc(
  input: RegistrationCalcInput,
): RegistrationCalcResult {
  const dim = n(input.dimensionSqft);
  const price = n(input.pricePerSqft);
  const sr = n(input.srPerSqft);
  const amcRate = n(input.amcPerSqft);
  const years = n(input.amcYears);
  const gstPct = n(input.gstPercent);
  const stampPct = n(input.stampDutyPercent);
  const khata = n(input.khataTransfer);
  const regExp = n(input.registrationExpenses);
  const other = n(input.otherCharges);

  const bank = sr * dim;
  const payment = (price - sr) * dim;
  const totalPropertyCost = bank + payment;
  const stampDuty = dim * sr * (stampPct / 100);
  const amcBase = dim * amcRate * years;
  const amcGst = amcBase * (gstPct / 100);
  const amcTotal = amcBase + amcGst;
  const totalRegistrationCharges =
    stampDuty + amcTotal + khata + regExp + other;
  const overallTotalCost = totalPropertyCost + totalRegistrationCharges;

  return {
    bank,
    payment,
    totalPropertyCost,
    stampDuty,
    amcBase,
    amcGst,
    amcTotal,
    khataTransfer: khata,
    registrationExpenses: regExp,
    otherCharges: other,
    totalRegistrationCharges,
    overallTotalCost,
  };
}

export function totalSitePrice(pricePerSqft: number, dimensionSqft: number) {
  return n(pricePerSqft) * n(dimensionSqft);
}

export function srTotalCost(srPerSqft: number, dimensionSqft: number) {
  return n(srPerSqft) * n(dimensionSqft);
}

export function totalPending(totalPrice: number, totalPaid: number) {
  return Math.max(0, n(totalPrice) - n(totalPaid));
}
