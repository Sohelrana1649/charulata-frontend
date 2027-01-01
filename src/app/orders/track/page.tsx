'use client';

import React, { useEffect, useState } from 'react';
import { useTrackOrderMutation } from '@/store/api/orderApi';
import { Package, Truck, Search, User, MapPin, Wallet, Loader2 } from 'lucide-react';
import { STATUS_BADGE_COLORS } from '@/constants/orderStatus';
import { useTranslation } from '@/i18n/LanguageContext';

const STATUS_LABELS_BN: Record<string, string> = {
  Pending: 'অর্ডার পেয়েছি',
  Confirmed: 'অর্ডার নিশ্চিত হয়েছে',
  Processing: 'প্রস্তুত করা হচ্ছে',
  Packed: 'প্যাক করা হয়েছে',
  Shipped: 'কুরিয়ারে পাঠানো হয়েছে',
  'Out for delivery': 'ডেলিভারির জন্য বের হয়েছে',
  Delivered: 'ডেলিভারি সম্পন্ন',
  Cancelled: 'অর্ডার বাতিল হয়েছে',
  Returned: 'ফেরত এসেছে',
};

const inputClass =
  'w-full px-4 py-3 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] text-sm focus:outline-none focus:border-[var(--brand)] placeholder-gray-500 transition-colors duration-200';

export default function TrackOrderPage() {
  const { locale } = useTranslation();
  const bn = locale === 'bn';
  const [trackOrder, { isLoading }] = useTrackOrderMutation();
  const [orderId, setOrderId] = useState('');
  const [phone, setPhone] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [trackingInfo, setTrackingInfo] = useState<any>(null);

  // The order success page links here with the order number filled in
  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.search).get('orderId');
    if (fromLink) setOrderId(fromLink);
  }, []);

  const statusLabel = (status: string) => (bn && STATUS_LABELS_BN[status]) || status;
  const dateLabel = (value: string, withTime = true) =>
    new Date(value).toLocaleString(bn ? 'bn-BD' : 'en-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    } as Intl.DateTimeFormatOptions);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setTrackingInfo(null);

    if (!orderId.trim() || !phone.trim()) {
      setErrorMsg(bn ? 'অর্ডার নম্বর ও ফোন নম্বর দুটোই দিন।' : 'Please enter both order number and phone number.');
      return;
    }

    try {
      const res = await trackOrder({ orderId: orderId.trim(), phone: phone.trim() }).unwrap();
      setTrackingInfo(res.data);
    } catch (err: any) {
      const status = err?.status;
      if (status === 404) {
        setErrorMsg(
          bn
            ? 'অর্ডার নম্বর বা ফোন নম্বর মিলছে না। আবার দেখে লিখুন।'
            : 'The order number and phone number do not match. Please check and try again.'
        );
      } else {
        setErrorMsg(
          (status === 429 && err?.data?.message) ||
            (bn ? 'এখন দেখানো যাচ্ছে না। একটু পর আবার চেষ্টা করুন।' : 'Something went wrong. Please try again shortly.')
        );
      }
    }
  };

  const isClosed = ['Delivered', 'Cancelled', 'Returned'].includes(trackingInfo?.deliveryStatus);
  const due = Math.max(0, (trackingInfo?.totalAmount || 0) - (trackingInfo?.advanceAmount || 0));

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 flex-1 w-full">
      <div className="flex items-center space-x-2.5 mb-8 justify-center">
        <Truck className="text-[var(--brand)]" size={26} />
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--foreground)] font-serif">
          {bn ? 'অর্ডার ট্র্যাক করুন' : 'Track Your Order'}
        </h1>
      </div>

      <div className="max-w-md mx-auto bg-[var(--card)] border border-[var(--border)] p-6 rounded-2xl shadow-sm mb-10">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="track-order-id" className="block text-xs font-semibold text-gray-500 mb-1">
              {bn ? 'অর্ডার নম্বর' : 'Order number'}
            </label>
            <input
              id="track-order-id"
              type="text"
              autoComplete="off"
              placeholder="CL-20270101-123456"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="track-phone" className="block text-xs font-semibold text-gray-500 mb-1">
              {bn ? 'যে ফোন নম্বর দিয়ে অর্ডার করেছেন' : 'Phone number used for the order'}
            </label>
            <input
              id="track-phone"
              type="tel"
              autoComplete="tel"
              placeholder="01XXXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={inputClass}
            />
          </div>

          {errorMsg && (
            <div role="alert" className="p-3.5 bg-red-500/10 text-red-500 rounded-lg text-xs font-medium border border-red-500/20">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-[var(--brand)] text-white py-3 rounded-lg font-semibold hover:opacity-90 transition shadow-md flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search size={16} />}
            <span>{isLoading ? (bn ? 'খোঁজা হচ্ছে...' : 'Searching...') : bn ? 'অর্ডার দেখুন' : 'Track order'}</span>
          </button>
        </form>
      </div>

      {trackingInfo && (
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl shadow-md p-6 sm:p-8 space-y-8 animate-fade-in">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[var(--border)] pb-5">
            <div>
              <span className="text-xs text-gray-500">{bn ? 'অর্ডার নম্বর' : 'Order number'}</span>
              <h2 className="text-lg font-mono font-bold text-[var(--foreground)] mt-0.5">{trackingInfo.orderId}</h2>
              {!isClosed && trackingInfo.estimatedDeliveryDate && (
                <p className="text-xs text-gray-500 mt-1">
                  {bn ? 'সম্ভাব্য ডেলিভারি: ' : 'Estimated delivery: '}
                  {dateLabel(trackingInfo.estimatedDeliveryDate, false)}
                </p>
              )}
            </div>
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${
                STATUS_BADGE_COLORS[trackingInfo.deliveryStatus] || 'bg-slate-500/10 text-slate-400 border-slate-500/20'
              }`}
            >
              {statusLabel(trackingInfo.deliveryStatus)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { icon: User, label: bn ? 'প্রাপক' : 'Recipient', value: trackingInfo.shippingAddress?.recipientName },
              { icon: MapPin, label: bn ? 'জেলা' : 'District', value: trackingInfo.shippingAddress?.district },
              {
                icon: Wallet,
                label: isClosed ? (bn ? 'মোট' : 'Total') : bn ? 'ডেলিভারির সময় দিতে হবে' : 'To pay on delivery',
                value: `৳${(isClosed ? trackingInfo.totalAmount : due).toLocaleString(bn ? 'bn-BD' : 'en-US')}`,
              },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-start space-x-3">
                <div className="p-2 rounded-lg bg-[var(--brand)]/10 text-[var(--brand)] shrink-0 border border-[var(--brand)]/20">
                  <Icon size={18} />
                </div>
                <div>
                  <p className="text-xs text-gray-500">{label}</p>
                  <p className="text-sm font-semibold text-[var(--foreground)] mt-0.5">{value}</p>
                </div>
              </div>
            ))}
          </div>

          <ul className="border-t border-[var(--border)] pt-5 space-y-2">
            {trackingInfo.items?.map((item: any, idx: number) => (
              <li key={idx} className="flex justify-between gap-4 text-sm text-[var(--foreground)]">
                <span>
                  {item.title} <span className="text-gray-500">× {item.quantity}</span>
                </span>
                <span className="font-semibold shrink-0">
                  ৳{(item.price * item.quantity).toLocaleString(bn ? 'bn-BD' : 'en-US')}
                </span>
              </li>
            ))}
          </ul>

          <div className="border-t border-[var(--border)] pt-6">
            <h3 className="text-sm font-bold text-[var(--foreground)] mb-6 flex items-center space-x-1.5">
              <Package size={16} className="text-[var(--brand)]" />
              <span>{bn ? 'অর্ডারের অগ্রগতি' : 'Order progress'}</span>
            </h3>

            <div className="relative pl-6 space-y-8 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-[var(--border)]">
              {trackingInfo.timeline?.map((event: any, idx: number) => (
                <div key={idx} className="relative">
                  <span className="absolute -left-6 top-1 h-4.5 w-4.5 rounded-full bg-[var(--brand)] ring-4 ring-[var(--background)] flex items-center justify-center">
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                  </span>
                  <p className="text-sm font-bold text-[var(--foreground)]">{statusLabel(event.status)}</p>
                  <p className="text-xs text-gray-500 mt-1">{dateLabel(event.timestamp)}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
