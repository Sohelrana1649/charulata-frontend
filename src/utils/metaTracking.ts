/**
 * Shared Meta Pixel (browser) + Conversions API (server) tracking helper.
 *
 * Every browser fbq() event that is also relayed to the backend CAPI endpoint
 * MUST use the same eventId so Meta can deduplicate them.
 *
 * NOTE: Purchase is NEVER fired from the frontend. The backend fires the
 * CAPI Purchase event once, when Admin accepts the order (Pending → Confirmed or any later status).
 */

type MetaUserData = Record<string, any>;

export interface TrackMetaOptions {
  /** Reuse an existing event ID instead of generating a new one. */
  eventId?: string;
  /** Fire only the browser pixel; do not call the backend CAPI relay. */
  skipServer?: boolean;
  /** Meta test_event_code (auto-detected from URL / localStorage if omitted). */
  testEventCode?: string;
}

/** Events the backend /tracking/meta-event endpoint accepts (Purchase is server-side on Confirmed only). */
const CAPI_RELAY_EVENTS = ['ViewContent', 'AddToCart', 'InitiateCheckout', 'Contact', 'Search', 'OrderPlaced'];


const SKU_MAP_STORAGE_KEY = 'meta_catalog_sku_map_v1';
let skuMapCache: Record<string, string> | null = null;

const readSkuMap = (): Record<string, string> => {
  if (skuMapCache) return skuMapCache;
  skuMapCache = {};
  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(SKU_MAP_STORAGE_KEY);
      if (raw) skuMapCache = JSON.parse(raw) || {};
    } catch {
      // ignore
    }
  }
  return skuMapCache as Record<string, string>;
};

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

/** Registers products so product _id can be resolved to the catalog id (SKU) later. */
export const registerCatalogProducts = (products: any[]): void => {
  if (!Array.isArray(products)) return;
  const map = readSkuMap();
  let changed = false;
  for (const p of products) {
    const sku = p?.sku ? String(p.sku).trim() : '';
    const id = p?._id || p?.id;
    if (sku && !OBJECT_ID_RE.test(sku) && id && map[String(id)] !== sku) {
      map[String(id)] = sku;
      changed = true;
    }
  }
  if (changed && typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(SKU_MAP_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }
};

/**
 * Loads the _id→sku map once per session. Some API payloads (e.g. /landing: flash sale, best selling,
 * new arrivals) return products WITHOUT sku, which would otherwise make content_ids fall back to _id and
 * miss the catalog (g:id = sku).
 */
export const ensureCatalogSkuMap = async (): Promise<void> => {
  if (typeof window === 'undefined') return;
  try {
    if (Object.keys(readSkuMap()).length > 0) return;
    const res = await fetch(`${getApiUrl()}/products?limit=2000`);
    if (!res.ok) return;
    const json = await res.json();
    const list = json?.data?.products || json?.products || (Array.isArray(json?.data) ? json.data : []);
    registerCatalogProducts(list);
  } catch {
    // Silent fail: tracking must never break the UI
  }
};

/**
 * Helper to ensure the Meta Catalog ID format strictly matches
 * what is exported in the XML feed / Meta Catalog and the server CAPI Purchase.
 * Meta Feed exports: String(product.sku || product._id || product.id)
 * If the object has no sku (e.g. landing-page payloads), the id is resolved to the sku via the cached map.
 */
/** Never let a raw MongoDB ObjectId leak into content_ids (it would not match the Meta Catalog retailer_id). */
const safeCatalogId = (value: string, context?: any): string => {
  const v = (value || '').trim();
  if (!v) {
    console.error('[Meta Catalog ID] Missing product SKU for Meta Catalog retailer_id:', context || 'unknown product');
    return '';
  }
  if (OBJECT_ID_RE.test(v)) {
    console.error(`[Meta Catalog ID] Blocked MongoDB ObjectId "${v}" from content_ids — valid product.sku required.`);
    return '';
  }
  return v;
};

export const getCatalogProductId = (product: any): string => {
  if (!product) return '';
  if (typeof product === 'string' || typeof product === 'number') {
    const id = String(product).trim();
    if (!id) return '';
    return safeCatalogId(readSkuMap()[id] || id, id);
  }
  const sku = product.sku !== undefined && product.sku !== null ? String(product.sku).trim() : '';
  if (sku) return safeCatalogId(sku, product._id || product.id || product.title);
  const id = product._id || product.id;
  if (!id) {
    console.error('[Meta Catalog ID] Product has neither sku nor _id:', product?.title || product);
    return '';
  }
  const idStr = String(id).trim();
  const mappedSku = readSkuMap()[idStr];
  if (mappedSku) return safeCatalogId(mappedSku, idStr);
  return safeCatalogId(idStr, product?.title || idStr);
};

/** crypto.randomUUID() with a safe fallback. */
export const generateEventId = (): string => {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fall through to fallback
  }
  return `evt_${Date.now()}_${Math.random().toString(36).substring(2, 12)}${Math.random().toString(36).substring(2, 8)}`;
};

/** Helper to get cookie value by name (e.g. _fbp, _fbc) */
export const getCookie = (name: string): string | undefined => {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : undefined;
};

const META_COOKIE_MAX_AGE_SECONDS = 90 * 24 * 60 * 60; // 90 days

/** Writes a first-party Meta cookie (_fbp / _fbc) for 90 days, shared across www / apex. */
const writeMetaCookie = (name: '_fbp' | '_fbc', value: string): void => {
  const root = window.location.hostname.endsWith('charulatalifestyle.com') ? '; domain=.charulatalifestyle.com' : '';
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${value}; max-age=${META_COOKIE_MAX_AGE_SECONDS}; path=/${root}; SameSite=Lax${secure}`;
  if (!getCookie(name) && root) {
    document.cookie = `${name}=${value}; max-age=${META_COOKIE_MAX_AGE_SECONDS}; path=/; SameSite=Lax${secure}`;
  }
};

/**
 * Returns the _fbp browser ID. On slow connections the first ViewContent is relayed to the server
 * before fbevents.js has loaded and set _fbp, so the cookie is created here in Meta's own format
 * (fb.1.<timestampMs>.<random>). fbevents.js reuses an existing _fbp, so browser and server match.
 */
export const getFbp = (): string | undefined => {
  const existing = getCookie('_fbp');
  if (existing || typeof document === 'undefined') return existing;
  try {
    writeMetaCookie('_fbp', `fb.1.${Date.now()}.${Math.floor(Math.random() * 1e17)}`);
  } catch {
    // ignore
  }
  return getCookie('_fbp'); // undefined when cookies are blocked
};

const FBC_STORAGE_KEY = 'meta_fbc';

/** Writes the _fbc cookie (90 days, shared across www / apex) + localStorage backup. */
const persistFbc = (fbc: string): void => {
  if (typeof document === 'undefined' || !fbc) return;
  try {
    writeMetaCookie('_fbc', fbc);
  } catch {
    // ignore
  }
  try {
    localStorage.setItem(FBC_STORAGE_KEY, fbc);
  } catch {
    // ignore
  }
};

/**
 * Call on every landing / route change. If the URL carries ?fbclid=... and no matching _fbc cookie exists,
 * stores fb.1.<timestamp>.<fbclid> (fbclid case preserved exactly) in 90-day _fbc cookie + localStorage
 * so it survives navigation to /checkout.
 */
export const captureFbclid = (): void => {
  if (typeof window === 'undefined') return;
  try {
    const rawFbclid = new URLSearchParams(window.location.search).get('fbclid');
    if (!rawFbclid) {
      // If _fbc cookie already exists (e.g. written by fbevents.js), mirror it to localStorage
      const existingCookie = getCookie('_fbc');
      if (existingCookie) {
        try { localStorage.setItem(FBC_STORAGE_KEY, existingCookie); } catch { /* ignore */ }
      }
      return;
    }
    const cleanFbclid = rawFbclid.trim(); // preserve exact uppercase/lowercase characters
    if (!cleanFbclid) return;

    const existing = getCookie('_fbc');
    if (existing && existing.endsWith(`.${cleanFbclid}`)) {
      // Keep localStorage backup in sync without altering the original creation timestamp
      try { localStorage.setItem(FBC_STORAGE_KEY, existing); } catch { /* ignore */ }
      return;
    }
    persistFbc(`fb.1.${Date.now()}.${cleanFbclid}`);
  } catch {
    // ignore
  }
};

/** _fbc cookie → localStorage backup → fbclid in the current URL (persisted on the fly). */
export const getFbc = (): string | undefined => {
  const cookie = getCookie('_fbc');
  if (cookie) return cookie;
  if (typeof window === 'undefined') return undefined;
  try {
    const stored = localStorage.getItem(FBC_STORAGE_KEY);
    if (stored) {
      persistFbc(stored); // restore the cookie if it was cleared
      return stored;
    }
  } catch {
    // ignore
  }
  try {
    const fbclid = new URLSearchParams(window.location.search).get('fbclid');
    if (fbclid) {
      const fbc = `fb.1.${Date.now()}.${fbclid.trim()}`;
      persistFbc(fbc);
      return fbc;
    }
  } catch {
    // ignore
  }
  return undefined;
};

/** Returns the active Meta test_event_code (URL param is persisted to localStorage). */
export const getMetaTestEventCode = (): string | undefined => {
  if (typeof window === 'undefined') return undefined;
  try {
    const urlCode = new URLSearchParams(window.location.search).get('test_event_code');
    if (urlCode) {
      localStorage.setItem('meta_test_event_code', urlCode);
      return urlCode;
    }
    return localStorage.getItem('meta_test_event_code') || undefined;
  } catch {
    return undefined;
  }
};

const getApiUrl = () => process.env.NEXT_PUBLIC_API_URL || 'https://api.charulatalifestyle.com/api/v1';

/**
 * POSTs an event to the backend CAPI relay using the GIVEN eventId.
 * Never generates its own ID (that would break deduplication).
 */
export const sendServerMetaEvent = (
  eventName: string,
  eventId: string,
  customData?: any,
  userData?: MetaUserData,
  testEventCode?: string
): void => {
  if (typeof window === 'undefined' || !eventId) return;
  try {
    const fbp = getFbp();
    const fbc = getFbc();
    const eventSourceUrl = window.location.href;
    const payload = {
      eventName,
      eventId,
      eventSourceUrl,
      _eventSourceUrl: eventSourceUrl,
      _fbp: fbp,
      _fbc: fbc,
      customData,
      userData: { fbp, fbc, ...(userData || {}) },
      testEventCode: testEventCode || getMetaTestEventCode(),
    };

    fetch(`${getApiUrl()}/tracking/meta-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Silent fail: tracking must never break the UI
  }
};

/**
 * Fires a Meta event in the browser (fbq) and the server (CAPI relay) with ONE shared eventId.
 * Client-only; safe to call anywhere. Returns the eventId used (or '' when run on the server).
 */
export const trackMetaEvent = (
  eventName: string,
  customData?: any,
  userData?: MetaUserData,
  options?: TrackMetaOptions
): string => {
  if (typeof window === 'undefined') return '';
  if (String(eventName || '').trim().toLowerCase() === 'purchase') {
    console.warn('[Meta Pixel] Browser Purchase is disabled — Purchase is backend CAPI only.');
    return '';
  }

  const eventId = options?.eventId || generateEventId();
  try {
    // 1. Browser pixel, with explicit eventID for deduplication
    const fbq = (window as any).fbq;
    if (typeof fbq === 'function') {
      fbq('track', eventName, customData, { eventID: eventId });
    } else if (process.env.NODE_ENV === 'development') {
      console.log(`[Meta Pixel Log] track: ${eventName}`, customData || '', { eventID: eventId });
    }

    // 2. Server CAPI relay with the SAME eventId (never for Purchase: the order API sends it)
    if (!options?.skipServer && CAPI_RELAY_EVENTS.includes(eventName)) {
      sendServerMetaEvent(eventName, eventId, customData, userData, options?.testEventCode);
    }
  } catch {
    // Silent fail: tracking must never break the UI
  }
  return eventId;
};

/** Like trackMetaEvent, but for trackCustom events (browser only; no CAPI relay). */
export const trackMetaCustomEvent = (eventName: string, customData?: any, eventId?: string): string => {
  if (typeof window === 'undefined') return '';
  if (String(eventName || '').trim().toLowerCase() === 'purchase') {
    console.warn('[Meta Pixel] Browser Purchase is disabled — Purchase is backend CAPI only.');
    return '';
  }
  const id = eventId || generateEventId();
  try {
    const fbq = (window as any).fbq;
    if (typeof fbq === 'function') fbq('trackCustom', eventName, customData, { eventID: id });
  } catch {
    // ignore
  }
  return id;
};

/**
 * Fires the custom "OrderPlaced" event (Browser Pixel trackCustom + CAPI relay)
 * with event_id = `placed_${orderId}` when a COD/online order is initially placed (Pending).
 * Guarded by sessionStorage (`order_placed_${orderId}`) so page refreshes never re-fire it.
 * Meta does NOT count OrderPlaced as a Purchase conversion.
 */
export const trackOrderPlaced = (
  orderId: string,
  customData?: any,
  userData?: MetaUserData
): boolean => {
  if (typeof window === 'undefined') return false;
  const cleanOrderId = String(orderId || '').trim();
  if (!cleanOrderId) return false;

  const sessionKey = `order_placed_${cleanOrderId}`;
  try {
    if (sessionStorage.getItem(sessionKey)) return false;
    sessionStorage.setItem(sessionKey, '1');
  } catch {
    // storage unavailable: proceed once in-memory
  }

  const eventId = `placed_${cleanOrderId}`;
  try {
    const fbq = (window as any).fbq;
    if (typeof fbq === 'function') {
      fbq('trackCustom', 'OrderPlaced', customData, { eventID: eventId });
    } else if (process.env.NODE_ENV === 'development') {
      console.log('[Meta Pixel Log] trackCustom: OrderPlaced', customData || '', { eventID: eventId });
    }
    sendServerMetaEvent('OrderPlaced', eventId, customData, userData);
  } catch {
    // Silent fail
  }
  return true;
};

/**
 * DISABLED (Backend-only Meta CAPI Purchase Architecture).
 * Purchase is sent ONLY by the backend CAPI, atomically once, when Admin changes the
 * order status from Pending to an accepted status (eventID `pur_<orderId>`). This stub is kept only so
 * any stray import compiles; it never calls fbq and never authorizes the Purchase Shield.
 */
export const trackMetaPurchase = (_orderKey?: string, _customData?: any): boolean => {
  if (process.env.NODE_ENV === 'development') {
    console.warn('[Meta Pixel] trackMetaPurchase() is disabled — Purchase is backend CAPI only.');
  }
  return false;
};
