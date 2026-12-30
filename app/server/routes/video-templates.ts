import express from 'express';

import { authenticateJWT } from '../middleware/auth-middleware';
import { asyncHandler } from '../utils/async-handler';
import { validateRequest } from '../middleware/validate-request';
import videoTemplatesController from '../controllers/video-templates.controller';
import {
  createFromVideoBodySchema,
  createVideoTemplateBodySchema,
  updateVideoTemplateBodySchema,
  videoTemplateIdParamSchema
} from '../validations/video-templates.validations';
import { connectMongo } from '../models/connect';

const router = express.Router();

router.use(
  asyncHandler(async (req, res, next) => {
    await connectMongo(true);
    next();
  })
);

router.get('/', authenticateJWT, asyncHandler(videoTemplatesController.getTemplates));

router.post(
  '/',
  authenticateJWT,
  validateRequest({ body: createVideoTemplateBodySchema }),
  asyncHandler(videoTemplatesController.createTemplate)
);

router.post(
  '/from-video',
  authenticateJWT,
  validateRequest({ body: createFromVideoBodySchema }),
  asyncHandler(videoTemplatesController.createFromVideo)
);

router.get(
  '/:id',
  authenticateJWT,
  validateRequest({ params: videoTemplateIdParamSchema }),
  asyncHandler(videoTemplatesController.getTemplate)
);

router.put(
  '/:id',
  authenticateJWT,
  validateRequest({ params: videoTemplateIdParamSchema, body: updateVideoTemplateBodySchema }),
  asyncHandler(videoTemplatesController.updateTemplate)
);

router.post(
  '/:id/duplicate',
  authenticateJWT,
  validateRequest({ params: videoTemplateIdParamSchema }),
  asyncHandler(videoTemplatesController.duplicateTemplate)
);

router.delete(
  '/:id',
  authenticateJWT,
  validateRequest({ params: videoTemplateIdParamSchema }),
  asyncHandler(videoTemplatesController.deleteTemplate)
);

export default router;
