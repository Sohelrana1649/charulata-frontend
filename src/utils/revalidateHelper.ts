/**
 * On-Demand Revalidation Helper (Instant Cache Invalidation)
 *
 * Why this is needed:
 * Next.js App Router uses Incremental Static Regeneration (ISR) with time-based caching
 * (e.g. 2m or 5m windows). When an Admin Creates, Updates, or Deletes products, categories,
 * or banners, the live site would normally serve stale cached HTML until the timer expires.
 *
 * Calling triggerOnDemandRevalidation() immediately purges Vercel's edge cache and rebuilds
 * the pages on-demand so changes appear instantly on live site.
 */

export interface RevalidateOptions {
  paths?: string[];
  tags?: string[];
}

export async function triggerOnDemandRevalidation(options: RevalidateOptions): Promise<void> {
  const { paths = [], tags = [] } = options;

  // Clean empty strings or falsy values
  const cleanedPaths = Array.from(new Set(paths.filter((p): p is string => Boolean(p && typeof p === 'string' && p.trim() !== ''))));
  const cleanedTags = Array.from(new Set(tags.filter((t): t is string => Boolean(t && typeof t === 'string' && t.trim() !== ''))));

  if (cleanedPaths.length === 0 && cleanedTags.length === 0) {
    return;
  }

  try {
    // Non-blocking asynchronous fetch to our internal Next.js API revalidation route
    if (typeof window !== 'undefined') {
      // Authorized by the admin's own login token; a secret here would be public in the JS bundle
      const token = localStorage.getItem('charulata_token');
      if (!token) return;

      fetch('/api/revalidate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          paths: cleanedPaths,
          tags: cleanedTags,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (process.env.NODE_ENV === 'development') {
            console.log('[On-Demand Revalidation Success]:', data);
          }
        })
        .catch((err) => {
          console.warn('[On-Demand Revalidation Non-blocking Fetch Warning]:', err);
        });
    }
  } catch (error) {
    // Never let revalidation errors break or block admin DB write actions
    console.warn('[On-Demand Revalidation Caught Warning]:', error);
  }
}
