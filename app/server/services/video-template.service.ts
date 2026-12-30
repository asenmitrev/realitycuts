import type { IVideoTemplate, TemplateElement } from 'shared/types';
import { normalizeTemplateElements, templateFromVideo } from 'shared/utils/templates';
import videoTemplateRepository from '../repositories/video-template.repository';
import videoAIDataRepository from '../repositories/video-ai-data.repository';
import { BadRequestError, ForbiddenError, NotFoundError } from '../errors';
import { fillTemplateSlots, type SlotFillContext } from './templates/fill-template-slots';

type TemplateInput = Omit<IVideoTemplate, '_id' | 'userId' | 'createdAt' | 'updatedAt'>;

export class VideoTemplateService {
  async getTemplatesForUser(userId: string): Promise<IVideoTemplate[]> {
    return videoTemplateRepository.findByUserId(userId);
  }

  /** @throws {NotFoundError|ForbiddenError} */
  async getTemplate(id: string, userId: string): Promise<IVideoTemplate> {
    const template = await videoTemplateRepository.findById(id);
    if (!template) throw new NotFoundError('Template not found.');
    if (template.userId !== userId) throw new ForbiddenError('You do not have access to this template.');
    return { ...template, elements: normalizeTemplateElements(template.elements) };
  }

  async createTemplate(userId: string, data: TemplateInput): Promise<IVideoTemplate> {
    return videoTemplateRepository.create({ ...data, userId, elements: normalizeTemplateElements(data.elements) });
  }

  async updateTemplate(id: string, userId: string, data: Partial<TemplateInput>): Promise<IVideoTemplate> {
    await this.getTemplate(id, userId);
    const update = data.elements ? { ...data, elements: normalizeTemplateElements(data.elements) } : data;
    const updated = await videoTemplateRepository.update(id, update);
    if (!updated) throw new NotFoundError('Template not found.');
    return updated;
  }

  async duplicateTemplate(id: string, userId: string): Promise<IVideoTemplate> {
    const { name, description, orientation, elements, captions } = await this.getTemplate(id, userId);
    return videoTemplateRepository.create({ userId, name: `${name} (copy)`, description, orientation, elements, captions });
  }

  async deleteTemplate(id: string, userId: string): Promise<void> {
    await this.getTemplate(id, userId);
    await videoTemplateRepository.deleteById(id);
  }

  /** Saves an existing video project as a reusable template. */
  async createFromVideo(
    userId: string,
    { videoId, name, orientation }: { videoId: string; name?: string; orientation: IVideoTemplate['orientation'] }
  ): Promise<IVideoTemplate> {
    const video = await videoAIDataRepository.findById(videoId, false);
    if (!video) throw new NotFoundError('Video not found.');
    if (video.userId !== userId) throw new ForbiddenError('You do not have access to this video.');
    const data = templateFromVideo(video, orientation);
    return videoTemplateRepository.create({ ...data, name: name || data.name, userId });
  }

  /**
   * Resolves a template for one video: fills slots with AI and returns a snapshot of the elements.
   * The snapshot is stored on the video, so later template edits never alter existing videos.
   */
  async resolveForVideo(
    templateId: string,
    userId: string,
    ctx: SlotFillContext
  ): Promise<{ templateId: string; templateOverlays: TemplateElement[]; captions?: IVideoTemplate['captions'] }> {
    if (!templateId) throw new BadRequestError('Template id is mandatory.');
    const template = await this.getTemplate(templateId, userId);
    const templateOverlays = await fillTemplateSlots(template.elements, ctx);
    return { templateId, templateOverlays, captions: template.captions };
  }
}

export default new VideoTemplateService();
