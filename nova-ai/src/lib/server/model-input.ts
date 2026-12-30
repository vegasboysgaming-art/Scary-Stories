import { z } from "zod";

const price = z.number().min(0).max(100_000);

export const ModelInput = z.object({
  provider: z.enum(["anthropic", "openai", "google", "openrouter", "custom"]),
  model_id: z.string().trim().min(1, "Enter the provider's model ID.").max(200),
  display_name: z.string().trim().min(1, "Enter a name to show people.").max(80),
  description: z.string().trim().max(200),
  enabled: z.boolean(),
  supports_vision: z.boolean(),
  supports_tools: z.boolean(),
  supports_effort: z.boolean(),
  context_window: z.number().int().min(1000).max(10_000_000),
  max_output_tokens: z.number().int().min(256).max(1_000_000),
  input_price: price,
  output_price: price,
  cache_read_price: price,
  cache_write_price: price,
  min_rank: z.number().int().min(0).max(9),
  sort_order: z.number().int().min(0).max(10_000),
});
