import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { Button } from './ui';

export interface ConfirmAction {
  label: string;
  variant?: 'primary' | 'lime' | 'ghost' | 'danger';
  onPress?: () => void | Promise<void>;
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  actions: ConfirmAction[];
}

type ShowConfirm = (options: ConfirmOptions) => void;

const ConfirmContext = createContext<ShowConfirm>(() => undefined);

export function useConfirm(): ShowConfirm {
  return useContext(ConfirmContext);
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<ConfirmOptions | null>(null);

  const show = useCallback((options: ConfirmOptions) => {
    setDialog(options);
  }, []);

  const close = useCallback(() => {
    setDialog(null);
  }, []);

  const runAction = (action: ConfirmAction) => {
    setDialog(null);
    if (action.onPress) {
      Promise.resolve(action.onPress()).catch(() => undefined);
    }
  };

  const stacked = (dialog?.actions.length ?? 0) > 2;

  return (
    <ConfirmContext.Provider value={show}>
      {children}
      <Modal
        visible={dialog !== null}
        transparent
        animationType="fade"
        onRequestClose={close}
      >
        <View style={styles.overlay}>
          <Pressable
            style={[StyleSheet.absoluteFill, styles.backdrop]}
            onPress={close}
            accessibilityLabel="Cerrar diálogo"
          />
          {dialog && (
            <View style={styles.card}>
              <Text style={styles.title}>{dialog.title}</Text>
              {!!dialog.message && <Text style={styles.message}>{dialog.message}</Text>}
              <View style={stacked ? styles.col : styles.row}>
                {dialog.actions.map((action) => (
                  <Button
                    key={action.label}
                    label={action.label}
                    variant={action.variant ?? 'ghost'}
                    onPress={() => runAction(action)}
                    style={stacked ? undefined : styles.flex}
                  />
                ))}
              </View>
            </View>
          )}
        </View>
      </Modal>
    </ConfirmContext.Provider>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
    gap: 12,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  message: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  col: {
    gap: 8,
    marginTop: 6,
  },
  flex: {
    flex: 1,
  },
});
