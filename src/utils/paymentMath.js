export const roundCashAmount = (value) => {
  const amount = Math.round(Number(value || 0));
  const remainder = amount % 10;

  if (remainder >= 1 && remainder <= 4) {
    return amount - remainder;
  }

  if (remainder === 5) {
    return amount;
  }

  if (remainder >= 6) {
    return amount + (10 - remainder);
  }

  return amount;
};

export const roundCashAmountDown = (value) => {
  const amount = Math.round(Number(value || 0));
  return amount - (amount % 10);
};

export const roundCashAmountUp = (value) => {
  const amount = Math.round(Number(value || 0));
  const remainder = amount % 10;

  if (remainder === 0) {
    return amount;
  }

  return amount + (10 - remainder);
};
