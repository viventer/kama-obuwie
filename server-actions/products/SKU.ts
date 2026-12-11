"use server";

import { redis } from "@/upstash/redis";
import { requireUser } from "../auth/session";
import {
  generateUniqueSKU as generateUniqueSKUInternal,
  SKU_REDIS_SET,
} from "./skuInternal";

/**
 * Generates a unique SKU that doesn't exist in Redis (server action - wymaga sesji).
 * Wewnętrzna wersja bez sesji: generateUniqueSKU w ./skuInternal.
 */
export const generateUniqueSKU = async (
  maxAttempts: number = 100,
): Promise<string> => {
  await requireUser(["ADMIN", "VERIFIED"]);
  return generateUniqueSKUInternal(maxAttempts);
};

/**
 * Generates multiple unique SKU codes using Redis for uniqueness checking
 * @param count - number of SKUs to generate
 * @param maxAttempts - maximum attempts per SKU generation (default: 100)
 * @returns array of unique SKU codes
 */
export const generateUniqueSKUs = async (
  count: number,
  maxAttempts: number = 100,
): Promise<string[]> => {
  const skus: string[] = [];

  for (let i = 0; i < count; i++) {
    const sku = await generateUniqueSKUInternal(maxAttempts);
    skus.push(sku);
  }

  return skus;
};

/**
 * Adds multiple SKUs to the Redis set (useful for migrating existing SKUs)
 * @param skus - array of SKUs to add
 */
export const addSKUsToUsed = async (skus: string[]): Promise<void> => {
  if (skus.length === 0) return;

  try {
    // Add each SKU individually to avoid TypeScript spread operator issues
    for (const sku of skus) {
      await redis.sadd(SKU_REDIS_SET, sku);
    }
  } catch (error) {
    console.error("Error adding multiple SKUs to Redis:", error);
  }
};

/**
 * Gets the count of used SKUs in Redis
 * @returns number of used SKUs
 */
export const getUsedSKUsCount = async (): Promise<number> => {
  try {
    const count = await redis.scard(SKU_REDIS_SET);
    return count;
  } catch (error) {
    console.error("Error getting SKUs count from Redis:", error);
    return 0;
  }
};

/**
 * Clears all used SKUs from Redis (use with caution)
 */
export const clearAllUsedSKUs = async (): Promise<void> => {
  try {
    await redis.del(SKU_REDIS_SET);
  } catch (error) {
    console.error("Error clearing SKUs from Redis:", error);
  }
};
