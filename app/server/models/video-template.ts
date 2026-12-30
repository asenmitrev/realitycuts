import mongoose from 'mongoose';
import type { IVideoTemplate, TemplateElement } from 'shared/types';
import './define-getters';

const templateElementSchema = new mongoose.Schema<TemplateElement>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    type: { type: String, enum: ['text', 'image', 'video'], required: true },
    mode: { type: String, enum: ['fixed', 'slot'], required: true },
    x: Number,
    y: Number,
    width: Number,
    height: Number,
    startTime: Number,
    endTime: Number,
    text: String,
    url: String,
    prompt: String,
    fit: { type: String, enum: ['cover', 'contain'] },
    style: {
      fontFamily: String,
      fontSize: Number,
      color: String,
      backgroundColor: String,
      align: { type: String, enum: ['left', 'center', 'right'] },
      isUppercase: Boolean
    }
  },
  { _id: false }
);

const videoTemplateSchema = new mongoose.Schema<IVideoTemplate>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    description: String,
    orientation: { type: String, enum: ['VERTICAL', 'HORIZONTAL'], default: 'VERTICAL' },
    elements: { type: [templateElementSchema], default: [] },
    captions: { type: mongoose.Schema.Types.Mixed }
  },
  { timestamps: true }
);

export const VideoTemplate = mongoose.model('VideoTemplate', videoTemplateSchema);
