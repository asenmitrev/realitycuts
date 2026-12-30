import { Response } from 'express';
import { AuthenticatedRequest } from '../types';
import videoTemplateService from '../services/video-template.service';

export default {
  getTemplates: async (req: AuthenticatedRequest, res: Response) => {
    res.json(await videoTemplateService.getTemplatesForUser(req.user!.user_id));
  },

  getTemplate: async (req: AuthenticatedRequest, res: Response) => {
    res.json(await videoTemplateService.getTemplate(req.params.id, req.user!.user_id));
  },

  createTemplate: async (req: AuthenticatedRequest, res: Response) => {
    res.json(await videoTemplateService.createTemplate(req.user!.user_id, req.body));
  },

  updateTemplate: async (req: AuthenticatedRequest, res: Response) => {
    res.json(await videoTemplateService.updateTemplate(req.params.id, req.user!.user_id, req.body));
  },

  duplicateTemplate: async (req: AuthenticatedRequest, res: Response) => {
    res.json(await videoTemplateService.duplicateTemplate(req.params.id, req.user!.user_id));
  },

  createFromVideo: async (req: AuthenticatedRequest, res: Response) => {
    res.json(await videoTemplateService.createFromVideo(req.user!.user_id, req.body));
  },

  deleteTemplate: async (req: AuthenticatedRequest, res: Response) => {
    await videoTemplateService.deleteTemplate(req.params.id, req.user!.user_id);
    res.json({ message: 'Template deleted successfully.' });
  }
};
