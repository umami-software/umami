import {
  Box,
  Button,
  Card,
  CardContent,
  CardFooter,
  DialogFooter,
  Form,
  FormField,
  FormSubmitButton,
  Loading,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  TextInput,
} from '@umami/react-zen';
import { useRef } from 'react';
import cardStyles from '@/components/common/FormCard.module.css';
import { useBoardQuery, useMessages, useNavigation, useUpdateQuery } from '@/components/hooks';
import { BOARD_TYPES, type BoardType, getBoardType } from '@/lib/boards';
import type { Board } from '@/lib/types';

interface BoardFormValues {
  name: string;
  description: string;
  type: BoardType;
}

function getDefaultValues(board?: Partial<Board>): BoardFormValues {
  const boardType = board ? getBoardType(board, { coerceDashboard: true }) : BOARD_TYPES.website;

  return {
    name: board?.name ?? '',
    description: board?.description ?? '',
    type: boardType,
  };
}

export function BoardEditForm({
  boardId,
  teamId,
  onSave,
  onClose,
}: {
  boardId?: string;
  teamId?: string;
  onSave?: (board: Board) => void | Promise<void>;
  onClose?: () => void;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { teamId: navigationTeamId } = useNavigation();
  const resolvedTeamId = teamId ?? navigationTeamId;
  const { data: board, isLoading } = useBoardQuery(boardId || '');
  const { mutateAsync, error, isPending, touch, toast } = useUpdateQuery(
    boardId ? `/boards/${boardId}` : '/boards',
    {
      id: boardId,
      teamId: resolvedTeamId,
    },
  );
  const values = getDefaultValues(board);
  const resetRef = useRef<((nextValues?: BoardFormValues) => void) | null>(null);
  const isDialog = Boolean(onClose);

  const handleSubmit = async (data: BoardFormValues) => {
    const result = await mutateAsync({
      name: data.name,
      description: data.description,
      type: data.type,
      ...(boardId ? { parameters: board?.parameters } : {}),
    });

    resetRef.current?.(data);
    toast(t(messages.saved));
    touch('boards');
    touch(`board:${result.id}`);
    await onSave?.(result);
    onClose?.();
  };

  if (boardId && isLoading) {
    return isDialog ? (
      <Loading placement="absolute" />
    ) : (
      <Card className={cardStyles.card}>
        <Loading placement="absolute" />
      </Card>
    );
  }

  return (
    <Form onSubmit={handleSubmit} error={getErrorMessage(error)} values={values}>
      {({ formState: { isDirty }, reset, watch, setValue }) => {
        resetRef.current = reset;
        const type = watch('type') as BoardType;

        const boardSourceItems = [
          { value: BOARD_TYPES.website, label: t(labels.website) },
          { value: BOARD_TYPES.pixel, label: t(labels.pixel) },
          { value: BOARD_TYPES.link, label: t(labels.link) },
          { value: BOARD_TYPES.mixed, label: t(labels.multipleSources) },
        ];

        const selectedItem =
          boardSourceItems.find(item => item.value === type) ?? boardSourceItems[0];

        const handleTypeChange = (value: string | number | null) => {
          setValue('type', value as BoardType, { shouldDirty: true });
        };

        const fields = (
          <>
            <FormField name="name" label={t(labels.name)} rules={{ required: t(labels.required) }}>
              <TextInput autoComplete="off" autoFocus={!boardId} placeholder={t(labels.untitled)} />
            </FormField>
            <FormField name="description" label={t(labels.description)}>
              <TextInput
                autoComplete="off"
                asTextArea
                resize="vertical"
                placeholder={t(labels.addDescription)}
              />
            </FormField>
            <FormField
              name="type"
              label={t(labels.dataSource)}
              rules={{ required: t(labels.required) }}
            >
              {() => (
                <Box width="100%" maxWidth="360px">
                  {boardId ? (
                    <Text>{selectedItem.label}</Text>
                  ) : (
                    <Select items={boardSourceItems} value={type} onValueChange={handleTypeChange}>
                      <SelectTrigger style={{ width: '100%' }}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        <SelectGroup>
                          {boardSourceItems.map(item => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  )}
                </Box>
              )}
            </FormField>
          </>
        );

        if (isDialog) {
          return (
            <>
              {fields}
              <DialogFooter>
                <Button variant="outline" disabled={isPending} onClick={onClose}>
                  {t(labels.cancel)}
                </Button>
                <FormSubmitButton disabled={isPending}>{t(labels.save)}</FormSubmitButton>
              </DialogFooter>
            </>
          );
        }

        return (
          <Card>
            <CardContent className={cardStyles.content}>{fields}</CardContent>
            <CardFooter className={cardStyles.actions}>
              <FormSubmitButton variant="outline" disabled={!isDirty || isPending}>
                {t(labels.save)}
              </FormSubmitButton>
            </CardFooter>
          </Card>
        );
      }}
    </Form>
  );
}
