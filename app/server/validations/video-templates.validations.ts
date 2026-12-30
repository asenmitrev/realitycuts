import { z } from 'zod';
import { mongoIdParamSchema } from '../middleware/validate-request';

export const videoTemplateIdParamSchema = mongoIdParamSchema;

const percent = z.number().min(0).max(100);
const seconds = z.number().min(0).max(36000);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected a #RRGGBB color');

export const templateElementSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  type: z.enum(['text', 'image', 'video']),
  mode: z.enum(['fixed', 'slot']),
  x: percent,
  y: percent,
  width: z.number().min(1).max(100),
  height: z.number().min(1).max(100),
  startTime: seconds.optional(),
  endTime: seconds.optional(),
  text: z.string().max(500).optional(),
  url: z.string().url().max(2048).regex(/^https?:\/\//i, 'Only http(s) URLs are allowed').optional(),
  prompt: z.string().max(500).optional(),
  fit: z.enum(['cover', 'contain']).optional(),
  style: z
    .object({
      fontFamily: z.string().max(80).optional(),
      fontSize: z.number().min(8).max(400).optional(),
      color: color.optional(),
      backgroundColor: color.optional(),
      align: z.enum(['left', 'center', 'right']).optional(),
      isUppercase: z.boolean().optional()
    })
    .optional()
});

export const createVideoTemplateBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional(),
  orientation: z.enum(['VERTICAL', 'HORIZONTAL']).default('VERTICAL'),
  elements: z.array(templateElementSchema).max(30).default([]),
  captions: z.object({}).passthrough().optional()
});

export const updateVideoTemplateBodySchema = createVideoTemplateBodySchema.partial();

export const createFromVideoBodySchema = z.object({
  videoId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid video id'),
  name: z.string().trim().min(1).max(120).optional(),
  orientation: z.enum(['VERTICAL', 'HORIZONTAL']).default('VERTICAL')
});
