import { getDynamicBaseUrl } from '@/store/api/baseApi';
import { clearGuestCart, getGuestCart } from './guestCart';

/**
 * Moves what the customer put in the cart before logging in into their account's cart.
 * Call it with the new token before storing the login, so the first cart they see is complete.
 * Never throws and never holds the login up for long: if it fails, the guest cart is kept for next time.
 */
export const moveGuestCartToAccount = async (token: string): Promise<void> => {
  const items = getGuestCart();
  if (items.length === 0) return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${getDynamicBaseUrl()}/cart/merge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        items: items.map((item) => ({
          product: item.product?._id || item.product?.id || item.product,
          quantity: item.quantity,
          color: item.color,
          size: item.size,
          selectedAttributes: item.selectedAttributes,
        })),
      }),
      signal: controller.signal,
    });
    if (res.ok) clearGuestCart();
  } catch (err) {
    console.error('Could not move the guest cart to the account:', err);
  } finally {
    clearTimeout(timer);
  }
};
