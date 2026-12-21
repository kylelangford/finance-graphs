import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { userSettings } from '../db/schema';
import { decryptIfNeeded } from './encryption';

/**
 * Resolve the Claude API key for a request, server-side only.
 * Order: explicit key from the request (used to test an unsaved key),
 * the user's saved key, then the server's own key.
 */
export async function resolveClaudeApiKey(userId: string, requestKey?: unknown): Promise<string | null> {
  if (typeof requestKey === 'string' && requestKey) return requestKey;

  const settings = await db.query.userSettings.findFirst({
    where: eq(userSettings.userId, userId),
  });

  return decryptIfNeeded(settings?.claudeApiKey ?? null) || import.meta.env.CLAUDE_API_KEY || null;
}
