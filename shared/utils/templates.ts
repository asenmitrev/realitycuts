import type { IVideoAIData, IVideoTemplate, TemplateElement, TemplateElementType, TemplateOrientation } from '../types';
import { convertToARGBString, secondsToTimestamp } from './captions';

export const TEMPLATE_REFERENCE_SIZE: Record<TemplateOrientation, { width: number; height: number }> = {
  VERTICAL: { width: 1080, height: 1920 },
  HORIZONTAL: { width: 1920, height: 1080 }
};

export const DEFAULT_TEMPLATE_TEXT_STYLE = {
  fontFamily: 'Montserrat-Bold',
  fontSize: 72,
  color: '#ffffff',
  align: 'center' as const,
  isUppercase: false
};

const clamp = (n: unknown, min: number, max: number, fallback: number) => {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return Math.min(max, Math.max(min, v));
};

export function newTemplateElementId(): string {
  return `el_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** A sensible starting element for the template editor. */
export function createTemplateElement(type: TemplateElementType, mode: TemplateElement['mode']): TemplateElement {
  const base = { id: newTemplateElementId(), type, mode };
  if (type === 'text') {
    return {
      ...base,
      name: mode === 'slot' ? 'Headline' : 'Text',
      x: 8,
      y: 10,
      width: 84,
      height: 12,
      text: mode === 'fixed' ? 'Your text' : undefined,
      prompt: mode === 'slot' ? 'A short, catchy headline for the video (max 6 words)' : undefined,
      style: { ...DEFAULT_TEMPLATE_TEXT_STYLE }
    };
  }
  return {
    ...base,
    name: type === 'image' ? (mode === 'fixed' ? 'Logo' : 'Image') : 'Video',
    x: mode === 'fixed' ? 4 : 10,
    y: mode === 'fixed' ? 4 : 30,
    width: mode === 'fixed' ? 20 : 80,
    height: mode === 'fixed' ? 8 : 30,
    fit: mode === 'fixed' ? 'contain' : 'cover',
    prompt: mode === 'slot' ? `A ${type} that illustrates the main topic of the video` : undefined
  };
}

/**
 * Normalizes stored elements: clamps boxes into the frame and fills style defaults, so partial or
 * older template data never breaks the editor or the renderer.
 */
export function normalizeTemplateElements(elements: Partial<TemplateElement>[] | undefined): TemplateElement[] {
  return (elements ?? [])
    .filter(e => e && (e.type === 'text' || e.type === 'image' || e.type === 'video'))
    .map(e => {
      const x = clamp(e.x, 0, 100, 0);
      const y = clamp(e.y, 0, 100, 0);
      const startTime = e.startTime === undefined || e.startTime === null ? undefined : clamp(e.startTime, 0, 36000, 0);
      const endTime = e.endTime === undefined || e.endTime === null ? undefined : clamp(e.endTime, 0, 36000, 0);
      return {
        ...e,
        id: e.id || newTemplateElementId(),
        name: e.name || e.type!,
        type: e.type!,
        mode: e.mode === 'slot' ? 'slot' : 'fixed',
        x,
        y,
        width: clamp(e.width, 1, 100 - x, Math.min(50, 100 - x)),
        height: clamp(e.height, 1, 100 - y, Math.min(20, 100 - y)),
        startTime,
        endTime: endTime !== undefined && startTime !== undefined && endTime <= startTime ? undefined : endTime,
        fit: e.fit === 'contain' ? 'contain' : 'cover',
        style: e.type === 'text' ? { ...DEFAULT_TEMPLATE_TEXT_STYLE, ...e.style } : e.style
      } as TemplateElement;
    });
}

/** Elements that can be drawn: fixed elements with content, or slots that have been filled. */
export function getRenderableElements(elements: TemplateElement[] | undefined): TemplateElement[] {
  return normalizeTemplateElements(elements).filter(e => (e.type === 'text' ? !!e.text?.trim() : !!e.url));
}

/** Pixel box of an element inside a frame of the given size (even values, as libx264 expects). */
export function getElementBox(element: TemplateElement, frame: { width: number; height: number }) {
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return {
    x: Math.round((element.x / 100) * frame.width),
    y: Math.round((element.y / 100) * frame.height),
    width: even((element.width / 100) * frame.width),
    height: even((element.height / 100) * frame.height)
  };
}

function wrapText(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let current = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (current && (current + ' ' + word).length > maxChars) {
        lines.push(current);
        current = word;
      } else {
        current = current ? `${current} ${word}` : word;
      }
    }
    lines.push(current);
  }
  return lines;
}

const escapeAss = (s: string) => s.replace(/[{}]/g, m => (m === '{' ? '(' : ')')).replace(/\\/g, '/');

/**
 * Builds an ASS subtitle file that draws the template's text elements at fixed positions.
 * Rendered by libass through FFmpeg's `subtitles` filter, the same path used for captions.
 */
export function getTemplateTextAssString(
  elements: TemplateElement[],
  frame: { width: number; height: number },
  durationSeconds: number
): string | null {
  const texts = getRenderableElements(elements).filter(e => e.type === 'text');
  if (!texts.length) return null;
  const isVertical = frame.width < frame.height;
  const reference = TEMPLATE_REFERENCE_SIZE[isVertical ? 'VERTICAL' : 'HORIZONTAL'];
  const scale = frame.width / reference.width;

  const styles: string[] = [];
  const events: string[] = [];
  texts.forEach((el, i) => {
    const style = { ...DEFAULT_TEMPLATE_TEXT_STYLE, ...el.style };
    // Field separators or line breaks in a font name would corrupt the ASS style line.
    const fontFamily = style.fontFamily.replace(/[,\r\n]/g, ' ').trim() || DEFAULT_TEMPLATE_TEXT_STYLE.fontFamily;
    const fontSize = Math.round(style.fontSize * scale);
    const hasBox = !!style.backgroundColor;
    const box = getElementBox(el, frame);
    // BorderStyle 3 draws an opaque box in OutlineColour behind the text.
    styles.push(
      `Style: T${i},${fontFamily},${fontSize},&${convertToARGBString(style.color)},&H000000FF,&${convertToARGBString(
        style.backgroundColor ?? '#000000'
      )},&H64000000,0,0,0,0,100,100,0,0,${hasBox ? 3 : 1},${hasBox ? Math.round(fontSize * 0.25) : Math.max(1, Math.round(fontSize * 0.04))},0,7,0,0,0,1`
    );
    const maxChars = Math.max(4, Math.floor(box.width / (fontSize * 0.55)));
    const content = style.isUppercase ? el.text!.toUpperCase() : el.text!;
    const text = wrapText(escapeAss(content), maxChars).join('\\N');
    const [an, px] = style.align === 'left' ? [7, box.x] : style.align === 'right' ? [9, box.x + box.width] : [8, box.x + box.width / 2];
    const start = el.startTime ?? 0;
    const end = Math.min(el.endTime ?? durationSeconds, durationSeconds);
    if (end <= start) return;
    events.push(
      `Dialogue: 1,${secondsToTimestamp(start)},${secondsToTimestamp(end)},T${i},,0,0,0,,{\\an${an}\\pos(${Math.round(px)},${box.y})}${text}`
    );
  });
  if (!events.length) return null;

  return `[Script Info]
ScriptType: v4.00+
WrapStyle: 2
PlayResX: ${frame.width}
PlayResY: ${frame.height}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
${styles.join('\n')}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join('\n')}
`;
}

/**
 * Turns an existing video into a reusable template. Overlays coming from a previous template keep
 * their role: slots are emptied so they get refilled, fixed branding is kept as-is.
 */
export function templateFromVideo(
  video: Pick<IVideoAIData, 'title' | 'captions' | 'templateOverlays'>,
  orientation: TemplateOrientation
): Omit<IVideoTemplate, '_id' | 'userId'> {
  const elements = normalizeTemplateElements(video.templateOverlays).map(e =>
    e.mode === 'slot' ? { ...e, text: undefined, url: undefined } : e
  );
  return {
    name: video.title ? `${video.title} template` : 'Untitled template',
    orientation,
    elements,
    captions: video.captions
  };
}
