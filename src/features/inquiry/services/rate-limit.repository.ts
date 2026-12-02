/**
 * Database access for rate limiting.
 *
 * The DynamoDB implementation (`rate-limit.repository.dynamodb.ts`) increments the bucket's
 * counter atomically, so two concurrent requests cannot both read the same count and both
 * allow themselves. The increment and the test happen in one write.
 */

export interface RateLimitVerdict {
  allowed: boolean;
  hitCount: number;
  limit: number;
  /** Seconds until the current window closes. Never zero. */
  retryAfterSeconds: number;
}

export interface RateLimitRepository {
  /** Increments the bucket's counter and reports whether the caller is within the limit. */
  hit(bucketKey: string, maxHits: number, windowSeconds: number): Promise<RateLimitVerdict>;
}
