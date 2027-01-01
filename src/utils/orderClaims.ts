/**
 * Tokens proving that this browser placed a guest order (returned by guest checkout).
 * The backend only attaches an order to a new account when its token is sent along.
 */
export const getOrderClaimTokens = (): Record<string, string> => {
  try {
    const orders = JSON.parse(localStorage.getItem('charulata_placed_orders') || '{}');
    const tokens: Record<string, string> = {};
    for (const [key, value] of Object.entries<any>(orders)) {
      if (typeof value?.claimToken === 'string') tokens[key] = value.claimToken;
    }
    return tokens;
  } catch {
    return {};
  }
};

/** Unique tokens, newest 50 at most, with the given order's token first. */
export const listOrderClaimTokens = (firstOrderId?: string): string[] => {
  const tokens = getOrderClaimTokens();
  const first = firstOrderId ? tokens[firstOrderId] : undefined;
  const rest = Object.values(tokens).reverse();
  return [...new Set(first ? [first, ...rest] : rest)].slice(0, 50);
};
