import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import { VideoTemplateService } from '../video-template.service';
import videoTemplateRepository from '../../repositories/video-template.repository';
import videoAIDataRepository from '../../repositories/video-ai-data.repository';
import { fillTemplateSlots } from '../templates/fill-template-slots';
import { ForbiddenError, NotFoundError } from '../../errors';

vi.mock('../../repositories/video-template.repository');
vi.mock('../../repositories/video-ai-data.repository');
vi.mock('../templates/fill-template-slots', () => ({ fillTemplateSlots: vi.fn() }));

const template = {
  _id: 't1',
  userId: 'u1',
  name: 'Promo',
  orientation: 'VERTICAL',
  elements: [{ id: 'a', name: 'Headline', type: 'text', mode: 'slot', x: 0, y: 0, width: 50, height: 10 }],
  captions: { fontFamily: 'Lobster' }
};

describe('VideoTemplateService', () => {
  let service: VideoTemplateService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new VideoTemplateService();
    (videoTemplateRepository.findById as Mock).mockResolvedValue(template);
    (videoTemplateRepository.create as Mock).mockImplementation(async data => ({ _id: 'new', ...data }));
  });

  it('rejects access to other users templates', async () => {
    await expect(service.getTemplate('t1', 'someone-else')).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.updateTemplate('t1', 'someone-else', { name: 'x' })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.deleteTemplate('t1', 'someone-else')).rejects.toBeInstanceOf(ForbiddenError);
    expect(videoTemplateRepository.update).not.toHaveBeenCalled();
    expect(videoTemplateRepository.deleteById).not.toHaveBeenCalled();
  });

  it('throws NotFound for a missing template', async () => {
    (videoTemplateRepository.findById as Mock).mockResolvedValue(null);
    await expect(service.getTemplate('t1', 'u1')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('duplicates a template as a new copy owned by the user', async () => {
    const copy = await service.duplicateTemplate('t1', 'u1');
    expect(videoTemplateRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1', name: 'Promo (copy)', captions: template.captions })
    );
    expect(copy._id).toBe('new');
  });

  it('creates a template from an owned video only', async () => {
    (videoAIDataRepository.findById as Mock).mockResolvedValue({ userId: 'u2', title: 'Clip' });
    await expect(
      service.createFromVideo('u1', { videoId: 'v'.repeat(24), orientation: 'VERTICAL' })
    ).rejects.toBeInstanceOf(ForbiddenError);

    (videoAIDataRepository.findById as Mock).mockResolvedValue({ userId: 'u1', title: 'Clip' });
    await service.createFromVideo('u1', { videoId: 'v'.repeat(24), orientation: 'HORIZONTAL' });
    expect(videoTemplateRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1', name: 'Clip template', orientation: 'HORIZONTAL', elements: [] })
    );
  });

  it('resolves a template into a filled snapshot for a video', async () => {
    const filled = [{ ...template.elements[0], text: 'Hello' }];
    (fillTemplateSlots as Mock).mockResolvedValue(filled);
    const result = await service.resolveForVideo('t1', 'u1', { script: 'script' });
    expect(result).toEqual({ templateId: 't1', templateOverlays: filled, captions: template.captions });
  });
});
