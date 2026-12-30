import { FC } from 'react';
import { FormControl, FormHelperText, FormLabel, Link, Select } from '@chakra-ui/react';
import { Link as RouterLink } from 'react-router-dom';
import { useVideoTemplates } from '../../hooks/useVideoTemplates';

type Props = { value?: string; onChange: (templateId: string | undefined) => void };

/** Optional template picker; an empty value means "no template" (the default, unchanged behavior). */
export const TemplateSelect: FC<Props> = ({ value, onChange }) => {
  const { data: templates } = useVideoTemplates();
  return (
    <FormControl>
      <FormLabel>Template</FormLabel>
      <Select value={value ?? ''} onChange={e => onChange(e.target.value || undefined)}>
        <option value="">No template</option>
        {templates?.map(t => (
          <option key={t._id} value={t._id}>
            {t.name}
          </option>
        ))}
      </Select>
      <FormHelperText>
        AI fills the template's text and media slots from your libraries.{' '}
        <Link as={RouterLink} to="/templates" textDecoration="underline">
          Manage templates
        </Link>
      </FormHelperText>
    </FormControl>
  );
};
