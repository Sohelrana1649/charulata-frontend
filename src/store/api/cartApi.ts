import { baseApi } from './baseApi';
import { getItemSelection, isSameSelection } from '@/utils/productVariants';

export interface ChangeCartVariantArgs {
  oldItemId: string;
  product: any;
  color?: string;
  size?: string;
  selectedAttributes?: Record<string, string>;
  newSelection: Record<string, string>;
}

export const cartApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCart: builder.query({
      query: () => '/cart',
      providesTags: ['Cart'],
    }),
    addToCart: builder.mutation({
      query: (item) => ({
        url: '/cart',
        method: 'POST',
        body: item,
      }),
      invalidatesTags: ['Cart'],
    }),
    updateCartQuantity: builder.mutation({
      query: ({ itemId, quantity }) => ({
        url: `/cart/${itemId}`,
        method: 'PATCH',
        body: { quantity },
      }),
      async onQueryStarted({ itemId, quantity }, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          cartApi.util.updateQueryData('getCart', undefined, (draft: any) => {
            const cart = draft?.data?.cart || draft?.cart || draft?.data || draft;
            if (cart?.items && Array.isArray(cart.items)) {
              const targetId = String(itemId);
              const item = cart.items.find((i: any) => 
                String(i._id) === targetId || 
                String(i.product?._id) === targetId || 
                String(i.product) === targetId
              );
              if (item) {
                item.quantity = quantity;
              }
            }
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: ['Cart'],
    }),
    removeFromCart: builder.mutation({
      query: (itemId) => ({
        url: `/cart/${itemId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Cart'],
    }),
    clearCart: builder.mutation({
      query: () => ({
        url: '/cart',
        method: 'DELETE',
      }),
      invalidatesTags: ['Cart'],
    }),
    /**
     * Changes the size / colour / options of a cart line on the line itself, so its card keeps its place.
     * (Adding a new line and deleting the old one would move the card to the bottom.)
     */
    changeCartItemVariant: builder.mutation<any, ChangeCartVariantArgs>({
      query: ({ oldItemId, color, size, selectedAttributes }) => ({
        url: `/cart/${oldItemId}`,
        method: 'PATCH',
        // null clears an old value; a missing field would leave it unchanged on the server
        body: { color: color ?? null, size: size ?? null, selectedAttributes: selectedAttributes ?? null },
      }),
      async onQueryStarted(arg, { dispatch, queryFulfilled }) {
        const { oldItemId, product, color, size, selectedAttributes, newSelection } = arg;
        const productId = String(product?._id || product?.id || product);
        const oldId = String(oldItemId);

        const patchResult = dispatch(
          cartApi.util.updateQueryData('getCart', undefined, (draft: any) => {
            const cart = draft?.data?.cart || draft?.cart || draft?.data || draft;
            if (!cart?.items || !Array.isArray(cart.items)) return;

            const oldIdx = cart.items.findIndex((i: any) => String(i._id) === oldId);
            if (oldIdx === -1) return;

            const dupIdx = cart.items.findIndex(
              (other: any, idx: number) =>
                idx !== oldIdx &&
                String(typeof other.product === 'object' ? other.product?._id : other.product) === productId &&
                isSameSelection(getItemSelection(product, other), newSelection)
            );

            const line = cart.items[oldIdx];
            line.color = color;
            line.size = size;
            line.selectedAttributes = selectedAttributes;
            if (dupIdx > -1) {
              line.quantity = (line.quantity || 1) + (cart.items[dupIdx].quantity || 1);
              cart.items.splice(dupIdx, 1);
            }
          })
        );

        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: ['Cart'],
    }),
  }),
  overrideExisting: true,
});

export const {
  useGetCartQuery,
  useLazyGetCartQuery,
  useAddToCartMutation,
  useUpdateCartQuantityMutation,
  useRemoveFromCartMutation,
  useClearCartMutation,
  useChangeCartItemVariantMutation,
} = cartApi;
