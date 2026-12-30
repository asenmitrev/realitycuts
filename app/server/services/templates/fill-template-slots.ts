import { ChatPromptTemplate } from '@langchain/core/prompts';
import { SystemMessage } from '@langchain/core/messages';
import { z } from 'zod';
import type { Alternative, TemplateElement } from 'shared/types';
import { normalizeTemplateElements } from 'shared/utils/templates';
import { getLlm } from '../../config/llm';
import { searchVideoEmbeddingsV2 } from '../vector-search.service';
import { logger } from '../logging';

export type SlotFillContext = {
  title?: string;
  script: string;
  privateLibraryIds?: string[];
  isAllPublicLibrariesSelected?: boolean;
  /** Library item ids already used in the video's b-roll, to avoid showing the same clip twice. */
  usedLibraryIds?: string[];
};

export type TextSlotRequest = { id: string; name: string; prompt: string; maxChars: number };

export type SlotFillDeps = {
  generateSlotTexts: (slots: TextSlotRequest[], ctx: SlotFillContext) => Promise<Record<string, string>>;
  searchLibrary: (query: string, ctx: SlotFillContext, excludeIds: string[]) => Promise<Alternative[]>;
};

const IMAGE_EXT = /\.(png|jpe?g|webp|gif)(\?|$)/i;

const SlotTextsSchema = z.object({
  slots: z.array(z.object({ id: z.string(), text: z.string() }))
});

const slotTextPrompt = ChatPromptTemplate.fromMessages<{ title: string; script: string; slots: string }>([
  new SystemMessage(
    'You fill the text placeholders of a branded short-video template. Write each text in the same language as the script. Keep every text within its character limit, do not use quotes or emojis, and only state things supported by the script.'
  ),
  [
    'human',
    'Video title: {title}\n\nScript:\n{script}\n\nPlaceholders (id | name | instructions | max characters):\n{slots}\n\nReturn one text per placeholder id.'
  ]
]);

export const defaultSlotFillDeps: SlotFillDeps = {
  async generateSlotTexts(slots, ctx) {
    const chain = slotTextPrompt.pipe(getLlm({ maxRetries: 2 }).withStructuredOutput(SlotTextsSchema));
    const result = await chain.invoke({
      title: ctx.title || 'Untitled',
      script: ctx.script.slice(0, 6000),
      slots: slots.map(s => `${s.id} | ${s.name} | ${s.prompt} | ${s.maxChars}`).join('\n')
    });
    return Object.fromEntries(result.slots.map(s => [s.id, s.text]));
  },
  async searchLibrary(query, ctx, excludeIds) {
    return searchVideoEmbeddingsV2(query, 10, ctx.privateLibraryIds, excludeIds, undefined, !!ctx.isAllPublicLibrariesSelected);
  }
};

/** Rough capacity of a text box, used to keep AI-written text from overflowing it. */
export function estimateMaxChars(el: TemplateElement): number {
  const fontSize = el.style?.fontSize ?? 72;
  const reference = 1080; // vertical reference width; horizontal boxes are wider, so this is conservative
  const charsPerLine = Math.max(4, Math.floor(((el.width / 100) * reference) / (fontSize * 0.55)));
  const lines = Math.max(1, Math.floor(((el.height / 100) * 1920) / (fontSize * 1.25)));
  return Math.min(280, charsPerLine * lines);
}

/**
 * Fills a template's slots for one video. Fixed elements are returned untouched. Failures are logged
 * and leave the slot empty (empty slots are simply not drawn), so a template never blocks generation.
 */
export async function fillTemplateSlots(
  elements: TemplateElement[],
  ctx: SlotFillContext,
  deps: SlotFillDeps = defaultSlotFillDeps
): Promise<TemplateElement[]> {
  const normalized = normalizeTemplateElements(elements);
  const filled = new Map<string, Partial<TemplateElement>>();

  const textSlots = normalized.filter(e => e.mode === 'slot' && e.type === 'text');
  if (textSlots.length) {
    try {
      const texts = await deps.generateSlotTexts(
        textSlots.map(e => ({
          id: e.id,
          name: e.name,
          prompt: e.prompt || `Text for "${e.name}"`,
          maxChars: estimateMaxChars(e)
        })),
        ctx
      );
      for (const e of textSlots) {
        const text = texts[e.id]?.trim();
        if (text) filled.set(e.id, { text: text.slice(0, estimateMaxChars(e)) });
      }
    } catch (error) {
      logger.warn('Template text slots could not be filled', { error: (error as Error).message });
    }
  }

  const exclude = new Set(ctx.usedLibraryIds ?? []);
  for (const e of normalized.filter(el => el.mode === 'slot' && el.type !== 'text')) {
    try {
      const query = [e.prompt || e.name, ctx.title].filter(Boolean).join('. ');
      const results = await deps.searchLibrary(query, ctx, [...exclude]);
      const pick =
        e.type === 'video'
          ? results.find(r => r.link && !IMAGE_EXT.test(r.link))
          : results.find(r => r.link && IMAGE_EXT.test(r.link)) ?? results.find(r => r.thumbnailUrl);
      if (!pick) continue;
      const url = e.type === 'video' || IMAGE_EXT.test(pick.link) ? pick.link : pick.thumbnailUrl;
      filled.set(e.id, { url });
      if (pick.dbId) exclude.add(pick.dbId);
    } catch (error) {
      logger.warn('Template media slot could not be filled', { slot: e.name, error: (error as Error).message });
    }
  }

  return normalized.map(e => (filled.has(e.id) ? { ...e, ...filled.get(e.id) } : e));
}
