import { VideoTemplate } from '../models/video-template';
import type { IVideoTemplate } from 'shared/types';

export class VideoTemplateRepository {
  async create(data: Omit<IVideoTemplate, '_id'>): Promise<IVideoTemplate> {
    const doc = await new VideoTemplate(data).save();
    return doc.toObject() as IVideoTemplate;
  }

  async findById(id: string): Promise<IVideoTemplate | null> {
    return (await VideoTemplate.findById(id).lean()) as IVideoTemplate | null;
  }

  async findByUserId(userId: string): Promise<IVideoTemplate[]> {
    return (await VideoTemplate.find({ userId }).sort({ updatedAt: -1 }).lean()) as IVideoTemplate[];
  }

  async update(id: string, data: Partial<Omit<IVideoTemplate, '_id' | 'userId'>>): Promise<IVideoTemplate | null> {
    return (await VideoTemplate.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true }).lean()) as IVideoTemplate | null;
  }

  async deleteById(id: string): Promise<boolean> {
    return !!(await VideoTemplate.findByIdAndDelete(id));
  }
}

export default new VideoTemplateRepository();
