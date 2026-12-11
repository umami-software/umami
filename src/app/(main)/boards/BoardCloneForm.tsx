import {
  Box,
  Button,
  DialogFooter,
  Form,
  FormField,
  FormSubmitButton,
  Loading,
  Text,
  TextField,
} from '@umami/react-zen';
import { useBoardQuery, useMessages, useUpdateQuery } from '@/components/hooks';
import {
  BOARD_TYPES,
  type BoardType,
  clearBoardEntity,
  getBoardType,
  isScopedBoardType,
} from '@/lib/boards';
import type { Board } from '@/lib/types';

interface BoardCloneFormValues {
  name: string;
  description: string;
  type: BoardType;
}

function getDefaultValues(board?: Partial<Board>): BoardCloneFormValues {
  const boardType = getBoardType(board, { coerceDashboard: true });

  return {
    name: board?.name ? `${board.name} copy` : '',
    description: board?.description ?? '',
    type: boardType,
  };
}

export function BoardCloneForm({
  boardId,
  onSave,
  onClose,
}: {
  boardId: string;
  onSave?: (board: Board) => void | Promise<void>;
  onClose?: () => void;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { data: board, isLoading } = useBoardQuery(boardId);
  const { mutateAsync, error, isPending, touch, toast } = useUpdateQuery(
    `/boards/${boardId}/clone`,
  );
  const values = getDefaultValues(board);
  const boardType = getBoardType(board, { coerceDashboard: true });

  const handleSubmit = async (data: BoardCloneFormValues) => {
    const result = await mutateAsync({
      name: data.name,
      description: data.description,
      parameters: isScopedBoardType(boardType)
        ? clearBoardEntity(board?.parameters)
        : board?.parameters,
    });

    toast(t(messages.saved));
    touch('boards');
    touch(`board:${result.id}`);
    await onSave?.(result);
    onClose?.();
  };

  if (isLoading) {
    return <Loading placement="absolute" />;
  }

  const boardSourceLabel =
    boardType === BOARD_TYPES.mixed
      ? t(labels.multipleSources)
      : boardType === BOARD_TYPES.pixel
        ? t(labels.pixel)
        : boardType === BOARD_TYPES.link
          ? t(labels.link)
          : t(labels.website);

  return (
    <Form onSubmit={handleSubmit} error={getErrorMessage(error)} values={values}>
      {() => (
        <>
          <FormField name="name" label={t(labels.name)} rules={{ required: t(labels.required) }}>
            <TextField autoComplete="off" autoFocus placeholder={t(labels.untitled)} />
          </FormField>
          <FormField name="description" label={t(labels.description)}>
            <TextField
              autoComplete="off"
              asTextArea
              resize="vertical"
              placeholder={t(labels.addDescription)}
            />
          </FormField>
          <FormField name="type" label={t(labels.dataSource)}>
            {() => (
              <Box width="100%" maxWidth="360px">
                <Text>{boardSourceLabel}</Text>
              </Box>
            )}
          </FormField>
          <DialogFooter>
            {onClose && (
              <Button variant="outline" disabled={isPending} onClick={onClose}>
                {t(labels.cancel)}
              </Button>
            )}
            <FormSubmitButton disabled={isPending}>Clone</FormSubmitButton>
          </DialogFooter>
        </>
      )}
    </Form>
  );
}
