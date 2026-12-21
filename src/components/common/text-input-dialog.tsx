import React, { useState } from 'react';
import { Button, Dialog, HelperText, Portal, TextInput } from 'react-native-paper';

interface TextInputDialogProps {
  visible: boolean;
  title: string;
  label: string;
  initialValue?: string;
  confirmLabel?: string;
  placeholder?: string;
  validate?: (value: string) => string | null;
  onDismiss: () => void;
  onConfirm: (value: string) => void | Promise<void>;
}

function TextInputDialogContent({
  title,
  label,
  initialValue = '',
  confirmLabel = 'Save',
  placeholder,
  validate,
  onDismiss,
  onConfirm,
}: Omit<TextInputDialogProps, 'visible'>) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    const trimmed = value.trim();
    if (!trimmed) {
      setError('This field cannot be empty.');
      return;
    }
    const validationError = validate?.(trimmed) ?? null;
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await onConfirm(trimmed);
      onDismiss();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Dialog.Title>{title}</Dialog.Title>
      <Dialog.Content>
        <TextInput
          mode="outlined"
          label={label}
          placeholder={placeholder}
          value={value}
          onChangeText={(next) => {
            setValue(next);
            if (error) setError(null);
          }}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={handleConfirm}
        />
        {error ? <HelperText type="error">{error}</HelperText> : null}
      </Dialog.Content>
      <Dialog.Actions>
        <Button onPress={onDismiss} disabled={submitting}>
          Cancel
        </Button>
        <Button onPress={handleConfirm} loading={submitting} disabled={submitting}>
          {confirmLabel}
        </Button>
      </Dialog.Actions>
    </>
  );
}

export function TextInputDialog({ visible, onDismiss, ...rest }: TextInputDialogProps) {
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        {visible ? <TextInputDialogContent onDismiss={onDismiss} {...rest} /> : null}
      </Dialog>
    </Portal>
  );
}
