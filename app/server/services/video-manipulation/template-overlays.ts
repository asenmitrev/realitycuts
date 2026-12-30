import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs';
import type { TemplateElement } from 'shared/types';
import { getElementBox, getRenderableElements, getTemplateTextAssString } from 'shared/utils/templates';
import { getMetadata } from './ffmpeg';
import { logger } from '../logging';

type Frame = { width: number; height: number };

/**
 * Builds the FFmpeg filtergraph that draws media elements (image/video) at their boxes.
 * Input 0 is the base video; media element `i` is input `i + 1`.
 */
export function buildTemplateOverlayFilter(media: TemplateElement[], frame: Frame, duration: number): string[] {
  const filters: string[] = [];
  let last = '0:v';
  media.forEach((el, i) => {
    const box = getElementBox(el, frame);
    const scaled = `tpl${i}`;
    const out = i === media.length - 1 ? 'vtpl' : `tplo${i}`;
    if (el.fit === 'contain') {
      filters.push(`[${i + 1}:v]scale=${box.width}:${box.height}:force_original_aspect_ratio=decrease,setsar=1[${scaled}]`);
    } else {
      filters.push(
        `[${i + 1}:v]scale=${box.width}:${box.height}:force_original_aspect_ratio=increase,crop=${box.width}:${box.height},setsar=1[${scaled}]`
      );
    }
    const start = el.startTime ?? 0;
    const end = Math.min(el.endTime ?? duration, duration);
    // contain: center the scaled media inside its box
    const x = el.fit === 'contain' ? `${box.x}+(${box.width}-overlay_w)/2` : `${box.x}`;
    const y = el.fit === 'contain' ? `${box.y}+(${box.height}-overlay_h)/2` : `${box.y}`;
    filters.push(`[${last}][${scaled}]overlay=x=${x}:y=${y}:enable='between(t,${start},${end})':eof_action=pass[${out}]`);
    last = out;
  });
  return filters;
}

/**
 * Draws a video's template overlays (fixed branding and filled slots) on top of `inputPath`.
 * Returns false and leaves the input untouched when there is nothing to draw.
 */
export async function addTemplateOverlays({
  inputPath,
  outputPath,
  elements,
  onProgress
}: {
  inputPath: string;
  outputPath: string;
  elements: TemplateElement[] | undefined;
  onProgress?: (percent: number) => void;
}): Promise<boolean> {
  const renderable = getRenderableElements(elements);
  if (!renderable.length) return false;

  const metadata = (await getMetadata(inputPath)) as {
    streams: { codec_type?: string; width?: number; height?: number }[];
    format: { duration?: number | string };
  };
  const videoStream = metadata.streams.find(s => s.codec_type === 'video');
  const frame = { width: videoStream?.width ?? 1080, height: videoStream?.height ?? 1920 };
  const duration = Number(metadata.format.duration ?? 0) || 60;

  const media = renderable.filter(e => e.type !== 'text');
  const filters = buildTemplateOverlayFilter(media, frame, duration);
  let videoLabel = filters.length ? 'vtpl' : '0:v';

  const assString = getTemplateTextAssString(renderable, frame, duration);
  const assPath = `./data/template-${Date.now()}.ass`;
  if (assString) {
    fs.writeFileSync(assPath, assString);
    filters.push(`[${videoLabel}]subtitles=${assPath}:fontsdir=./fonts[vtxt]`);
    videoLabel = 'vtxt';
  }
  if (!filters.length) return false;

  const command = ffmpeg(inputPath);
  for (const el of media) {
    command.input(el.url!).inputOptions(el.type === 'image' ? ['-loop', '1'] : ['-stream_loop', '-1']);
  }

  try {
    await new Promise<void>((resolve, reject) => {
      command
        .complexFilter(filters)
        .outputOptions('-map', `[${videoLabel}]`)
        .outputOptions('-map', '0:a?')
        .outputOptions('-t', String(duration))
        .outputOptions('-c:a', 'copy')
        .outputOptions('-c:v', 'libx264')
        .outputOptions('-pix_fmt', 'yuv420p')
        .outputOptions('-profile:v', 'high')
        .outputOptions('-crf', '18')
        .outputOptions('-maxrate', '12M')
        .outputOptions('-bufsize', '16M')
        .outputOptions('-movflags', 'faststart')
        .output(outputPath)
        .on('start', cmd => logger.debug('template overlay ffmpeg', { cmd }))
        .on('progress', p => p.percent && onProgress?.(p.percent))
        .on('error', err => {
          logger.error('Template overlay rendering failed', { error: err.message });
          reject(err);
        })
        .on('end', () => resolve())
        .run();
    });
  } finally {
    if (assString) fs.rmSync(assPath, { force: true });
  }
  return true;
}
