// When an owner's page details show (decision 0023). Claimed shops' owners publish straight to the page; a shop its
// owner added has its details looked over by a local admin until they're first approved.

/** Whether stored content shows on the page: published, and not waiting for (or sent back by) an admin. */
export const isLive = (c: { publishedAt: Date | null; review: string | null } | null | undefined): boolean =>
  !!c?.publishedAt && (c.review === null || c.review === 'approved');

/** Owner-added shops' details are reviewed until an admin first approves them. */
export const needsReview = (shop: { source: string }, c: { review: string | null } | null | undefined): boolean =>
  shop.source === 'owner' && c?.review !== 'approved';
