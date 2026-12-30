import { FC } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Badge, Box, Button, Container, Grid, Heading, HStack, IconButton, Spinner, Text } from '@chakra-ui/react';
import { CopyIcon, DeleteIcon, EditIcon } from '@chakra-ui/icons';
import { useConfirmDialogV2 } from '../../hooks/useConfirmDialog';
import { useDeleteVideoTemplate, useDuplicateVideoTemplate, useVideoTemplates } from '../../hooks/useVideoTemplates';
import { TemplateCanvas } from './TemplateCanvas';

export const TemplatesPage: FC = () => {
  const navigate = useNavigate();
  const { data: templates, isLoading } = useVideoTemplates();
  const duplicate = useDuplicateVideoTemplate();
  const remove = useDeleteVideoTemplate();
  const { dialogContent, awaitConfirmation } = useConfirmDialogV2({
    title: 'Delete this template?',
    type: 'delete',
    confirmText: 'Delete',
    cancelText: 'Cancel'
  });

  const onDelete = async (id: string) => {
    await awaitConfirmation();
    remove.mutate(id);
  };

  return (
    <Container maxW="6xl" py={8}>
      <HStack justifyContent="space-between" mb={2}>
        <Heading size="lg">Templates</Heading>
        <Button as={RouterLink} to="/templates/new" colorScheme="white" variant="outline">
          New Template
        </Button>
      </HStack>
      <Text color="gray.400" mb={6}>
        Design a layout once — fixed branding plus text, image and video slots — and AI fills the slots for every new
        video.
      </Text>
      {isLoading ? (
        <Spinner />
      ) : !templates?.length ? (
        <Text color="gray.300">No templates yet.</Text>
      ) : (
        <Grid templateColumns={{ base: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }} gap={6}>
          {templates.map(t => (
            <Box key={t._id} borderWidth="1px" borderColor="whiteAlpha.300" borderRadius="md" p={3}>
              <Box cursor="pointer" onClick={() => navigate(`/templates/${t._id}/edit`)}>
                <TemplateCanvas orientation={t.orientation} elements={t.elements} width={160} />
              </Box>
              <Text mt={2} fontWeight="semibold" noOfLines={1}>
                {t.name}
              </Text>
              <HStack justifyContent="space-between" mt={1}>
                <Badge>{t.elements.filter(e => e.mode === 'slot').length} slots</Badge>
                <HStack spacing={0}>
                  <IconButton
                    aria-label="Edit template"
                    icon={<EditIcon />}
                    size="sm"
                    variant="ghost"
                    onClick={() => navigate(`/templates/${t._id}/edit`)}
                  />
                  <IconButton
                    aria-label="Duplicate template"
                    icon={<CopyIcon />}
                    size="sm"
                    variant="ghost"
                    isLoading={duplicate.isLoading && duplicate.variables === t._id}
                    onClick={() => duplicate.mutate(t._id)}
                  />
                  <IconButton
                    aria-label="Delete template"
                    icon={<DeleteIcon />}
                    size="sm"
                    variant="ghost"
                    colorScheme="red"
                    isLoading={remove.isLoading && remove.variables === t._id}
                    onClick={() => onDelete(t._id)}
                  />
                </HStack>
              </HStack>
            </Box>
          ))}
        </Grid>
      )}
      {dialogContent}
    </Container>
  );
};
