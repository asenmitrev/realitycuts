import { useMutation, useQuery, useQueryClient } from 'react-query';
import { useToast } from '@chakra-ui/react';
import type { IVideoTemplate, TemplateOrientation } from 'shared/types';
import { useApiService } from './useApiService';

export type VideoTemplate = IVideoTemplate & { _id: string };
export type VideoTemplateInput = Pick<IVideoTemplate, 'name' | 'description' | 'orientation' | 'elements' | 'captions'>;

const LIST_KEY = 'videoTemplates';

export const useVideoTemplates = () => {
  const api = useApiService();
  return useQuery<VideoTemplate[]>({
    queryKey: [LIST_KEY],
    queryFn: () => api.get<VideoTemplate[]>('/api/video-templates')
  });
};

export const useVideoTemplate = (id?: string) => {
  const api = useApiService();
  return useQuery<VideoTemplate>({
    queryKey: ['videoTemplate', id],
    enabled: !!id,
    queryFn: () => api.get<VideoTemplate>(`/api/video-templates/${id}`)
  });
};

export const useSaveVideoTemplate = () => {
  const api = useApiService();
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, data }: { id?: string; data: VideoTemplateInput }) =>
      id
        ? api.put<VideoTemplate, VideoTemplateInput>(`/api/video-templates/${id}`, data)
        : api.post<VideoTemplate, VideoTemplateInput>('/api/video-templates', data),
    onSuccess: (template: VideoTemplate) => {
      queryClient.invalidateQueries([LIST_KEY]);
      queryClient.setQueryData(['videoTemplate', template._id], template);
      toast({ title: 'Template saved', status: 'success' });
    }
  });
};

export const useDuplicateVideoTemplate = () => {
  const api = useApiService();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<VideoTemplate>(`/api/video-templates/${id}/duplicate`),
    onSuccess: () => queryClient.invalidateQueries([LIST_KEY])
  });
};

export const useDeleteVideoTemplate = () => {
  const api = useApiService();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/video-templates/${id}`),
    onSuccess: () => queryClient.invalidateQueries([LIST_KEY])
  });
};

export const useCreateTemplateFromVideo = () => {
  const api = useApiService();
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (data: { videoId: string; name?: string; orientation: TemplateOrientation }) =>
      api.post<VideoTemplate, typeof data>('/api/video-templates/from-video', data),
    onSuccess: () => {
      queryClient.invalidateQueries([LIST_KEY]);
      toast({ title: 'Saved as template', status: 'success' });
    }
  });
};
