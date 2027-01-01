'use client';

import React from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import { toast } from 'react-toastify';
import { useRetryOrderPurchaseMutation } from '@/store/api/adminApi';

const LABELS: Record<string, { text: string; className: string }> = {
  not_eligible: { text: 'Not sent yet', className: 'text-muted-foreground' },
  pending: { text: 'Sending...', className: 'text-amber-600 dark:text-amber-400' },
  processing: { text: 'Sending...', className: 'text-amber-600 dark:text-amber-400' },
  sent: { text: 'Sent', className: 'text-emerald-600 dark:text-emerald-400' },
  skipped: { text: 'Old order (not tracked)', className: 'text-muted-foreground' },
  failed: { text: 'Failed', className: 'text-red-600 dark:text-red-400' },
};

const NOT_ACCEPTED = ['Pending', 'Cancelled', 'Returned'];

/** Shows whether the Meta Purchase event of an order was delivered, with a manual retry. */
export default function MetaPurchaseStatus({ order }: { order: any }) {
  const [retryPurchase, { isLoading }] = useRetryOrderPurchaseMutation();

  const tracking = order?.purchaseTracking;
  const label = LABELS[tracking?.status];
  // Orders created before tracking existed have no record: retrying could count them twice
  if (!label) return null;

  const isAccepted = !NOT_ACCEPTED.includes(order.deliveryStatus || 'Pending');
  const canRetry = isAccepted && (tracking.status === 'failed' || tracking.status === 'not_eligible');

  const handleRetry = async () => {
    try {
      const res: any = await retryPurchase(order._id).unwrap();
      const outcome = res?.data?.outcome;
      if (outcome?.dispatched) toast.success('Purchase sent to Meta');
      else toast.error(outcome?.errorMessage || outcome?.reason || 'Meta did not accept the event');
    } catch (err: any) {
      toast.error(err?.data?.message || 'Failed to send Purchase');
    }
  };

  return (
    <div>
      <span className="text-muted-foreground text-[10px] block">Meta Purchase Event:</span>
      <div className="flex items-center justify-between gap-2">
        <span className={`font-bold text-xs ${label.className}`}>{label.text}</span>
        {canRetry && (
          <button
            type="button"
            onClick={handleRetry}
            disabled={isLoading}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border bg-card text-[10px] font-bold hover:bg-muted transition cursor-pointer disabled:opacity-60"
          >
            {isLoading ? <Loader2 size={11} className="animate-spin" /> : <RotateCcw size={11} />}
            <span>Retry</span>
          </button>
        )}
      </div>
      {tracking.status === 'failed' && tracking.lastError && (
        <p className="text-[10px] text-muted-foreground break-words mt-0.5">{String(tracking.lastError).slice(0, 160)}</p>
      )}
    </div>
  );
}
