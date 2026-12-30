import { describe, it, expect, vi } from 'vitest';
import type { Alternative, TemplateElement } from 'shared/types';
import {
  createTemplateElement,
  getElementBox,
  getRenderableElements,
  getTemplateTextAssString,
  normalizeTemplateElements,
  templateFromVideo
} from 'shared/utils/templates';
import { buildTemplateOverlayFilter } from '../video-manipulation/template-overlays';
import { fillTemplateSlots, type SlotFillDeps } from '../templates/fill-template-slots';

vi.mock('../../config/llm', () => ({ getLlm: vi.fn() }));
vi.mock('../vector-search.service', () => ({ searchVideoEmbeddingsV2: vi.fn() }));

const el = (over: Partial<TemplateElement>): TemplateElement => ({
  id: over.id ?? 'e1',
  name: 'el',
  type: 'text',
  mode: 'fixed',
  x: 10,
  y: 10,
  width: 50,
  height: 10,
  ...over
});

describe('template utils', () => {
  it('normalizes partial and out-of-range elements', () => {
    const [a, ...rest] = normalizeTemplateElements([
      { type: 'text', x: 90, y: -5, width: 50, height: 500, startTime: 5, endTime: 2 } as Partial<TemplateElement>,
      { type: 'audio' } as unknown as Partial<TemplateElement>
    ]);
    expect(rest).toHaveLength(0);
    expect(a.id).toBeTruthy();
    expect(a.mode).toBe('fixed');
    expect(a).toMatchObject({ x: 90, y: 0, width: 10, height: 100, startTime: 5, endTime: undefined });
    expect(a.style?.fontFamily).toBe('Montserrat-Bold');
  });

  it('only renders elements with content', () => {
    const renderable = getRenderableElements([
      el({ id: 'a', text: 'Hi' }),
      el({ id: 'b', mode: 'slot', text: '  ' }),
      el({ id: 'c', type: 'image', mode: 'slot' }),
      el({ id: 'd', type: 'image', url: 'http://x/logo.png' })
    ]);
    expect(renderable.map(e => e.id)).toEqual(['a', 'd']);
  });

  it('computes even pixel boxes', () => {
    expect(getElementBox(el({ x: 10, y: 50, width: 33.3, height: 7 }), { width: 1080, height: 1920 })).toEqual({
      x: 108,
      y: 960,
      width: 360,
      height: 134
    });
  });

  it('builds an ASS file with positioned, escaped, uppercase text', () => {
    const ass = getTemplateTextAssString(
      [
        el({ id: 'a', text: 'hello {world}', style: { isUppercase: true, backgroundColor: '#ff0000' }, startTime: 1 }),
        el({ id: 'b', text: 'never shown', startTime: 20 })
      ],
      { width: 1080, height: 1920 },
      10
    )!;
    expect(ass).toContain('PlayResX: 1080');
    expect(ass).toContain('HELLO (WORLD)');
    expect(ass).toContain('\\an8\\pos(378,192)');
    expect(ass).toContain('00:00:01.00,00:00:10.00');
    expect(ass).not.toContain('NEVER SHOWN');
    // boxed style uses BorderStyle 3
    expect(ass).toMatch(/Style: T0,.*,0,0,0,0,100,100,0,0,3,/);
  });

  it('cannot inject ASS fields through the font name', () => {
    const ass = getTemplateTextAssString(
      [el({ text: 'x', style: { fontFamily: 'Evil,99\nDialogue: injected' } })],
      { width: 1080, height: 1920 },
      5
    )!;
    expect(ass).toContain('Style: T0,Evil 99 Dialogue: injected,72,');
    expect(ass.match(/^Dialogue:/gm)).toHaveLength(1);
  });

  it('returns null when there is no text to draw', () => {
    expect(getTemplateTextAssString([el({ type: 'image', url: 'http://x/a.png' })], { width: 1080, height: 1920 }, 5)).toBeNull();
  });

  it('turns a video into a template, emptying filled slots and keeping branding', () => {
    const t = templateFromVideo(
      {
        title: 'My video',
        captions: { fontFamily: 'Lobster' } as never,
        templateOverlays: [
          el({ id: 'slot', mode: 'slot', text: 'AI text', prompt: 'headline' }),
          el({ id: 'logo', type: 'image', url: 'http://x/logo.png' })
        ]
      },
      'VERTICAL'
    );
    expect(t.name).toBe('My video template');
    expect(t.captions).toEqual({ fontFamily: 'Lobster' });
    expect(t.elements.find(e => e.id === 'slot')).toMatchObject({ text: undefined, prompt: 'headline' });
    expect(t.elements.find(e => e.id === 'logo')?.url).toBe('http://x/logo.png');
  });

  it('creates editor defaults for each element kind', () => {
    expect(createTemplateElement('text', 'slot').prompt).toBeTruthy();
    expect(createTemplateElement('image', 'fixed')).toMatchObject({ fit: 'contain', name: 'Logo' });
  });
});

describe('buildTemplateOverlayFilter', () => {
  it('chains overlays and ends at [vtpl]', () => {
    const filters = buildTemplateOverlayFilter(
      [
        el({ id: 'a', type: 'image', url: 'u', fit: 'contain', x: 0, y: 0, width: 20, height: 10 }),
        el({ id: 'b', type: 'video', url: 'u', x: 10, y: 30, width: 80, height: 30, startTime: 1, endTime: 99 })
      ],
      { width: 1080, height: 1920 },
      6
    );
    expect(filters).toEqual([
      '[1:v]scale=216:192:force_original_aspect_ratio=decrease,setsar=1[tpl0]',
      "[0:v][tpl0]overlay=x=0+(216-overlay_w)/2:y=0+(192-overlay_h)/2:enable='between(t,0,6)':eof_action=pass[tplo0]",
      '[2:v]scale=864:576:force_original_aspect_ratio=increase,crop=864:576,setsar=1[tpl1]',
      "[tplo0][tpl1]overlay=x=108:y=576:enable='between(t,1,6)':eof_action=pass[vtpl]"
    ]);
  });
});

describe('fillTemplateSlots', () => {
  const alt = (link: string, dbId: string, thumbnailUrl?: string) => ({ link, dbId, thumbnailUrl }) as Alternative;

  const elements = [
    el({ id: 'title', mode: 'slot', prompt: 'headline', width: 80, height: 10 }),
    el({ id: 'logo', type: 'image', mode: 'fixed', url: 'http://x/logo.png' }),
    el({ id: 'clip', type: 'video', mode: 'slot', prompt: 'city at night' }),
    el({ id: 'pic', type: 'image', mode: 'slot', prompt: 'skyline' })
  ];

  it('fills text with the LLM and media from the library, without reusing clips', async () => {
    const deps: SlotFillDeps = {
      generateSlotTexts: vi.fn().mockResolvedValue({ title: '  Night City  ' }),
      searchLibrary: vi
        .fn()
        .mockResolvedValueOnce([alt('http://m/used.mp4', 'used'), alt('http://m/a.mp4', 'a')])
        .mockResolvedValueOnce([alt('http://m/b.mp4', 'b', 'http://m/b.jpg')])
    };
    const out = await fillTemplateSlots(elements, { title: 'Cities', script: 's', usedLibraryIds: ['x'] }, deps);

    expect(out.find(e => e.id === 'title')?.text).toBe('Night City');
    expect(out.find(e => e.id === 'logo')?.url).toBe('http://x/logo.png');
    expect(out.find(e => e.id === 'clip')?.url).toBe('http://m/used.mp4');
    // image slot falls back to the clip thumbnail when no image asset matches
    expect(out.find(e => e.id === 'pic')?.url).toBe('http://m/b.jpg');
    expect(deps.searchLibrary).toHaveBeenNthCalledWith(1, 'city at night. Cities', expect.anything(), ['x']);
    expect(deps.searchLibrary).toHaveBeenNthCalledWith(2, 'skyline. Cities', expect.anything(), ['x', 'used']);
  });

  it('leaves slots empty when AI or search fails', async () => {
    const deps: SlotFillDeps = {
      generateSlotTexts: vi.fn().mockRejectedValue(new Error('llm down')),
      searchLibrary: vi.fn().mockRejectedValue(new Error('search down'))
    };
    const out = await fillTemplateSlots(elements, { script: 's' }, deps);
    expect(out.find(e => e.id === 'title')?.text).toBeUndefined();
    expect(out.find(e => e.id === 'clip')?.url).toBeUndefined();
    expect(getRenderableElements(out).map(e => e.id)).toEqual(['logo']);
  });

  it('caps AI text to the box capacity', async () => {
    const deps: SlotFillDeps = {
      generateSlotTexts: vi.fn().mockResolvedValue({ title: 'x'.repeat(1000) }),
      searchLibrary: vi.fn().mockResolvedValue([])
    };
    const out = await fillTemplateSlots([elements[0]], { script: 's' }, deps);
    expect(out[0].text!.length).toBeLessThanOrEqual(280);
  });
});
