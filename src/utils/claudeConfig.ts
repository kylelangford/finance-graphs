import type Anthropic from '@anthropic-ai/sdk';

/** Settings shared by every Claude request. */
export function claudeRequestDefaults() {
  return {
    model: import.meta.env.PUBLIC_CLAUDE_MODEL || 'claude-haiku-5-5',
    max_tokens: parseInt(import.meta.env.PUBLIC_CLAUDE_MAX_TOKENS || '16000', 10),
    // On by default in current models and counted against max_tokens.
    // These are short formatting tasks that don't need it.
    thinking: { type: 'disabled' as const },
  };
}

/** Get the text of a response, or throw if Claude declined to answer. */
export function getResponseText(message: Anthropic.Message): string {
  if (message.stop_reason === 'refusal') {
    throw new Error('Claude declined to process this request.');
  }
  return message.content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map(block => block.text)
    .join('\n');
}
