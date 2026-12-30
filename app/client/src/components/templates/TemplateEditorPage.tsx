import { FC, ReactNode, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box,
  Button,
  Checkbox,
  Container,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  IconButton,
  Input,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Select,
  SimpleGrid,
  Spinner,
  Stack,
  Text,
  Textarea,
  VStack
} from '@chakra-ui/react';
import { AddIcon, DeleteIcon } from '@chakra-ui/icons';
import type { TemplateElement, TemplateElementMode, TemplateElementType, TemplateOrientation } from 'shared/types';
import { createTemplateElement } from 'shared/utils/templates';
import { useApiService } from '../../hooks/useApiService';
import { useSaveVideoTemplate, useVideoTemplate, VideoTemplateInput } from '../../hooks/useVideoTemplates';
import { fontOptions } from '../video-editor/CaptionEditorForm';
import { TemplateCanvas } from './TemplateCanvas';

type BrandAsset = { _id: string; name?: string; s3UploadId: { url: string; mimeType: string } };

const ADDABLE: { type: TemplateElementType; mode: TemplateElementMode; label: string }[] = [
  { type: 'text', mode: 'slot', label: 'AI text slot' },
  { type: 'video', mode: 'slot', label: 'AI video slot (from library)' },
  { type: 'image', mode: 'slot', label: 'AI image slot (from library)' },
  { type: 'text', mode: 'fixed', label: 'Fixed text' },
  { type: 'image', mode: 'fixed', label: 'Fixed image / logo' }
];

const emptyTemplate: VideoTemplateInput = { name: 'Untitled template', orientation: 'VERTICAL', elements: [] };

const num = (v: string) => (v === '' ? undefined : Number(v));

const Field: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <FormControl>
    <FormLabel fontSize="xs" mb={1} color="gray.400">
      {label}
    </FormLabel>
    {children}
  </FormControl>
);

export const TemplateEditorPage: FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const api = useApiService();
  const { data: loaded, isLoading } = useVideoTemplate(id);
  const save = useSaveVideoTemplate();
  const [draft, setDraft] = useState<VideoTemplateInput>(emptyTemplate);
  const [selectedId, setSelectedId] = useState<string>();
  const [brandAssets, setBrandAssets] = useState<BrandAsset[]>([]);

  useEffect(() => {
    if (loaded) {
      const { name, description, orientation, elements, captions } = loaded;
      setDraft({ name, description, orientation, elements, captions });
    }
  }, [loaded]);

  useEffect(() => {
    api
      .get<{ assets: BrandAsset[] }>('/api/brand-assets')
      .then(res => setBrandAssets((res.assets || []).filter(a => a.s3UploadId?.mimeType?.startsWith('image/'))))
      .catch(() => setBrandAssets([]));
  }, [api]);

  const selected = draft.elements.find(e => e.id === selectedId);

  const updateElement = (elId: string, patch: Partial<TemplateElement>) =>
    setDraft(d => ({ ...d, elements: d.elements.map(e => (e.id === elId ? { ...e, ...patch } : e)) }));
  const updateStyle = (patch: Partial<NonNullable<TemplateElement['style']>>) =>
    selected && updateElement(selected.id, { style: { ...selected.style, ...patch } });

  const addElement = (type: TemplateElementType, mode: TemplateElementMode) => {
    const el = createTemplateElement(type, mode);
    setDraft(d => ({ ...d, elements: [...d.elements, el] }));
    setSelectedId(el.id);
  };

  const removeElement = (elId: string) => {
    setDraft(d => ({ ...d, elements: d.elements.filter(e => e.id !== elId) }));
    setSelectedId(undefined);
  };

  const onSave = async () => {
    const elements = draft.elements.map(e => ({ ...e, name: e.name.trim() || e.type }));
    const saved = await save.mutateAsync({ id, data: { ...draft, elements } });
    if (!id) navigate(`/templates/${saved._id}/edit`, { replace: true });
  };

  if (id && isLoading) return <Spinner m={8} />;

  return (
    <Container maxW="6xl" py={8}>
      <HStack justifyContent="space-between" mb={6}>
        <Heading size="lg">{id ? 'Edit Template' : 'New Template'}</Heading>
        <HStack>
          <Button variant="ghost" onClick={() => navigate('/templates')}>
            Back
          </Button>
          <Button colorScheme="blue" onClick={onSave} isLoading={save.isLoading} isDisabled={!draft.name.trim()}>
            Save
          </Button>
        </HStack>
      </HStack>

      <Stack direction={{ base: 'column', md: 'row' }} spacing={8} align="flex-start">
        <VStack align="stretch" spacing={4}>
          <TemplateCanvas
            orientation={draft.orientation}
            elements={draft.elements}
            width={draft.orientation === 'HORIZONTAL' ? 480 : 300}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMove={(elId, x, y) => updateElement(elId, { x, y })}
          />
          <Text fontSize="xs" color="gray.500" maxW="300px">
            Drag elements to position them. Orange boxes are slots that AI fills for each new video.
          </Text>
        </VStack>

        <VStack flex={1} align="stretch" spacing={5}>
          <SimpleGrid columns={2} spacing={3}>
            <Field label="Name">
              <Input value={draft.name} maxLength={120} onChange={e => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <Field label="Orientation">
              <Select
                value={draft.orientation}
                onChange={e => setDraft({ ...draft, orientation: e.target.value as TemplateOrientation })}
              >
                <option value="VERTICAL">Vertical (9:16)</option>
                <option value="HORIZONTAL">Horizontal (16:9)</option>
              </Select>
            </Field>
          </SimpleGrid>

          <Box>
            <HStack justifyContent="space-between" mb={2}>
              <Text fontWeight="semibold">Elements</Text>
              <Menu>
                <MenuButton as={Button} size="sm" leftIcon={<AddIcon />} isDisabled={draft.elements.length >= 30}>
                  Add
                </MenuButton>
                <MenuList>
                  {ADDABLE.map(a => (
                    <MenuItem key={a.label} onClick={() => addElement(a.type, a.mode)}>
                      {a.label}
                    </MenuItem>
                  ))}
                </MenuList>
              </Menu>
            </HStack>
            {draft.elements.length === 0 && <Text color="gray.500">Add a slot or a branding element to start.</Text>}
            <VStack align="stretch" spacing={1}>
              {draft.elements.map(el => (
                <HStack
                  key={el.id}
                  px={2}
                  py={1}
                  borderRadius="md"
                  cursor="pointer"
                  bg={el.id === selectedId ? 'whiteAlpha.200' : undefined}
                  onClick={() => setSelectedId(el.id)}
                  justifyContent="space-between"
                >
                  <Text fontSize="sm">
                    {el.name}{' '}
                    <Text as="span" color={el.mode === 'slot' ? 'orange.300' : 'gray.500'}>
                      ({el.mode === 'slot' ? 'AI' : 'fixed'} {el.type})
                    </Text>
                  </Text>
                  <IconButton
                    aria-label="Remove element"
                    icon={<DeleteIcon />}
                    size="xs"
                    variant="ghost"
                    onClick={e => {
                      e.stopPropagation();
                      removeElement(el.id);
                    }}
                  />
                </HStack>
              ))}
            </VStack>
          </Box>

          {selected && (
            <VStack align="stretch" spacing={3} borderTopWidth="1px" borderColor="whiteAlpha.200" pt={4}>
              <SimpleGrid columns={2} spacing={3}>
                <Field label="Element name">
                  <Input
                    size="sm"
                    value={selected.name}
                    maxLength={80}
                    onChange={e => updateElement(selected.id, { name: e.target.value })}
                  />
                </Field>
                <Field label="Content">
                  <Select
                    size="sm"
                    value={selected.mode}
                    onChange={e => updateElement(selected.id, { mode: e.target.value as TemplateElementMode })}
                  >
                    <option value="slot">AI fills it per video</option>
                    <option value="fixed">Fixed (branding)</option>
                  </Select>
                </Field>
              </SimpleGrid>

              <SimpleGrid columns={{ base: 2, md: 6 }} spacing={3}>
                {(['x', 'y', 'width', 'height'] as const).map(k => (
                  <Field key={k} label={`${k} %`}>
                    <Input
                      size="sm"
                      type="number"
                      min={0}
                      max={100}
                      value={selected[k]}
                      onChange={e => updateElement(selected.id, { [k]: Number(e.target.value) || 0 })}
                    />
                  </Field>
                ))}
                <Field label="Start (s)">
                  <Input
                    size="sm"
                    type="number"
                    min={0}
                    value={selected.startTime ?? ''}
                    placeholder="0"
                    onChange={e => updateElement(selected.id, { startTime: num(e.target.value) })}
                  />
                </Field>
                <Field label="End (s)">
                  <Input
                    size="sm"
                    type="number"
                    min={0}
                    value={selected.endTime ?? ''}
                    placeholder="end"
                    onChange={e => updateElement(selected.id, { endTime: num(e.target.value) })}
                  />
                </Field>
              </SimpleGrid>

              {selected.mode === 'slot' ? (
                <Field label="Instructions for the AI">
                  <Textarea
                    size="sm"
                    maxLength={500}
                    value={selected.prompt ?? ''}
                    onChange={e => updateElement(selected.id, { prompt: e.target.value })}
                  />
                </Field>
              ) : selected.type === 'text' ? (
                <Field label="Text">
                  <Textarea
                    size="sm"
                    maxLength={500}
                    value={selected.text ?? ''}
                    onChange={e => updateElement(selected.id, { text: e.target.value })}
                  />
                </Field>
              ) : (
                <SimpleGrid columns={2} spacing={3}>
                  <Field label="Brand asset">
                    <Select
                      size="sm"
                      placeholder={brandAssets.length ? 'Choose…' : 'No brand assets uploaded'}
                      value={brandAssets.find(a => a.s3UploadId.url === selected.url)?._id ?? ''}
                      onChange={e =>
                        updateElement(selected.id, {
                          url: brandAssets.find(a => a._id === e.target.value)?.s3UploadId.url
                        })
                      }
                    >
                      {brandAssets.map(a => (
                        <option key={a._id} value={a._id}>
                          {a.name ?? a._id}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="…or image URL">
                    <Input
                      size="sm"
                      value={selected.url ?? ''}
                      onChange={e => updateElement(selected.id, { url: e.target.value || undefined })}
                    />
                  </Field>
                </SimpleGrid>
              )}

              {selected.type !== 'text' && (
                <Field label="Fit">
                  <Select
                    size="sm"
                    value={selected.fit ?? 'cover'}
                    onChange={e => updateElement(selected.id, { fit: e.target.value as 'cover' | 'contain' })}
                  >
                    <option value="cover">Fill box (crop)</option>
                    <option value="contain">Fit inside box</option>
                  </Select>
                </Field>
              )}

              {selected.type === 'text' && (
                <SimpleGrid columns={{ base: 2, md: 5 }} spacing={3} alignItems="end">
                  <Field label="Font">
                    <Select
                      size="sm"
                      value={selected.style?.fontFamily}
                      onChange={e => updateStyle({ fontFamily: e.target.value })}
                    >
                      {fontOptions.map(f => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Size (px)">
                    <Input
                      size="sm"
                      type="number"
                      min={8}
                      max={400}
                      value={selected.style?.fontSize ?? 72}
                      onChange={e => updateStyle({ fontSize: Number(e.target.value) })}
                    />
                  </Field>
                  <Field label="Color">
                    <Input
                      size="sm"
                      type="color"
                      value={selected.style?.color ?? '#ffffff'}
                      onChange={e => updateStyle({ color: e.target.value })}
                    />
                  </Field>
                  <Field label="Box color">
                    <HStack>
                      <Checkbox
                        isChecked={!!selected.style?.backgroundColor}
                        onChange={e => updateStyle({ backgroundColor: e.target.checked ? '#000000' : undefined })}
                      />
                      <Input
                        size="sm"
                        type="color"
                        isDisabled={!selected.style?.backgroundColor}
                        value={selected.style?.backgroundColor ?? '#000000'}
                        onChange={e => updateStyle({ backgroundColor: e.target.value })}
                      />
                    </HStack>
                  </Field>
                  <Field label="Align">
                    <Select
                      size="sm"
                      value={selected.style?.align ?? 'center'}
                      onChange={e => updateStyle({ align: e.target.value as 'left' | 'center' | 'right' })}
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </Select>
                  </Field>
                  <Checkbox
                    isChecked={!!selected.style?.isUppercase}
                    onChange={e => updateStyle({ isUppercase: e.target.checked })}
                  >
                    Uppercase
                  </Checkbox>
                </SimpleGrid>
              )}
            </VStack>
          )}

          {draft.captions && (
            <Text fontSize="sm" color="gray.400">
              This template also applies its saved caption style to new videos.
            </Text>
          )}
        </VStack>
      </Stack>
    </Container>
  );
};
