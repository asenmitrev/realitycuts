import { FC, PointerEvent as ReactPointerEvent, useRef } from 'react';
import { Box, Image, Text } from '@chakra-ui/react';
import type { TemplateElement, TemplateOrientation } from 'shared/types';
import { TEMPLATE_REFERENCE_SIZE } from 'shared/utils/templates';

type Props = {
  orientation: TemplateOrientation;
  elements: TemplateElement[];
  width: number;
  selectedId?: string;
  onSelect?: (id: string) => void;
  onMove?: (id: string, x: number, y: number) => void;
};

/** Scaled preview of a template frame; elements can be selected and dragged when handlers are given. */
export const TemplateCanvas: FC<Props> = ({ orientation, elements, width, selectedId, onSelect, onMove }) => {
  const ref = TEMPLATE_REFERENCE_SIZE[orientation] ?? TEMPLATE_REFERENCE_SIZE.VERTICAL;
  const height = (width * ref.height) / ref.width;
  const scale = width / ref.width;
  const drag = useRef<{ id: string; startX: number; startY: number; elX: number; elY: number } | null>(null);

  const onPointerDown = (e: ReactPointerEvent, el: TemplateElement) => {
    if (!onSelect) return;
    e.stopPropagation();
    onSelect(el.id);
    if (!onMove) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: el.id, startX: e.clientX, startY: e.clientY, elX: el.x, elY: el.y };
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || !onMove) return;
    const el = elements.find(x => x.id === d.id);
    if (!el) return;
    const x = Math.min(100 - el.width, Math.max(0, d.elX + ((e.clientX - d.startX) / width) * 100));
    const y = Math.min(100 - el.height, Math.max(0, d.elY + ((e.clientY - d.startY) / height) * 100));
    onMove(d.id, Math.round(x * 10) / 10, Math.round(y * 10) / 10);
  };

  return (
    <Box
      position="relative"
      w={`${width}px`}
      h={`${height}px`}
      bg="gray.700"
      backgroundImage="linear-gradient(160deg, #2d3748 0%, #1a202c 100%)"
      overflow="hidden"
      borderRadius="sm"
      onPointerMove={onPointerMove}
      onPointerUp={() => (drag.current = null)}
    >
      {elements.map(el => {
        const isSlot = el.mode === 'slot';
        const isSelected = el.id === selectedId;
        const style = el.style ?? {};
        return (
          <Box
            key={el.id}
            position="absolute"
            left={`${el.x}%`}
            top={`${el.y}%`}
            w={`${el.width}%`}
            h={`${el.height}%`}
            border={isSelected ? '2px solid' : '1px dashed'}
            borderColor={isSelected ? 'blue.300' : isSlot ? 'orange.300' : 'whiteAlpha.500'}
            bg={el.type === 'text' ? style.backgroundColor : isSlot ? 'whiteAlpha.200' : undefined}
            cursor={onMove ? 'move' : onSelect ? 'pointer' : undefined}
            onPointerDown={e => onPointerDown(e, el)}
            display="flex"
            alignItems="center"
            justifyContent={style.align === 'left' ? 'flex-start' : style.align === 'right' ? 'flex-end' : 'center'}
            userSelect="none"
          >
            {el.type === 'text' ? (
              <Text
                px="2%"
                color={style.color}
                fontFamily={style.fontFamily ? `'${style.fontFamily}', sans-serif` : undefined}
                fontSize={`${Math.max(4, (style.fontSize ?? 72) * scale)}px`}
                lineHeight={1.1}
                textAlign={style.align ?? 'center'}
                textTransform={style.isUppercase ? 'uppercase' : undefined}
                opacity={isSlot ? 0.7 : 1}
                fontStyle={isSlot ? 'italic' : undefined}
              >
                {isSlot ? `{${el.name}}` : el.text}
              </Text>
            ) : el.url && el.type === 'image' ? (
              <Image src={el.url} w="100%" h="100%" objectFit={el.fit ?? 'cover'} pointerEvents="none" />
            ) : (
              <Text fontSize="xs" color="whiteAlpha.800" textAlign="center" px={1} noOfLines={2}>
                {isSlot ? `AI ${el.type}: ${el.name}` : `${el.type}: ${el.name}`}
              </Text>
            )}
          </Box>
        );
      })}
    </Box>
  );
};
