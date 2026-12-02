import React from 'react';
import {
  Modal,
  Platform,
  StatusBar,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import BlockEditor from './BlockEditor';
import type {
  EditorPrefs,
  EditorTheme,
  ToolbarToolId,
} from '../editor/blocks';

interface UnifiedEditorNativeProps {
  visible: boolean;
  onClose: () => void;
  noteId: string;
  title: string;
  rawContent: string;
  availableNoteTitles: string[];
  theme: EditorTheme;
  prefs: EditorPrefs;
  toolbarIds: ToolbarToolId[];
  isZenMode: boolean;
  onChangePrefs: (prefs: EditorPrefs) => void;
  onChangeToolbar: (ids: ToolbarToolId[]) => void;
  onToggleZenMode: () => void;
  onChangeSerialized: (serialized: string) => void;
  onPressInternalLink: (title: string) => void;
}

/**
 * Unified native editor for Spaces.
 *
 * The existing Spaces BlockEditor is the editing engine inside this surface.
 * This keeps the same block model, serialization, formatting tools and
 * keyboard-aware toolbar instead of creating a second document format.
 */
export default function UnifiedEditorNative({
  visible,
  onClose,
  noteId,
  title,
  rawContent,
  availableNoteTitles,
  theme,
  prefs,
  toolbarIds,
  isZenMode,
  onChangePrefs,
  onChangeToolbar,
  onToggleZenMode,
  onChangeSerialized,
  onPressInternalLink,
}: UnifiedEditorNativeProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={[styles.root, { backgroundColor: theme.bg }]}>
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.surface,
              borderBottomColor: theme.border,
              paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) + 8 : 12,
            },
          ]}
        >
          <View style={styles.headingGroup}>
            <Text style={[styles.eyebrow, { color: theme.textDim }]}>
              NEXUS • SPACES
            </Text>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {title || 'Sem título'}
            </Text>
            <Text style={[styles.subtitle, { color: theme.textDim }]}>
              Editor Unificado • conteúdo vinculado a este tópico
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Fechar Editor Unificado"
            onPress={onClose}
            style={[styles.closeButton, { backgroundColor: theme.surfaceAlt }]}
          >
            <Text style={[styles.closeText, { color: theme.text }]}>Fechar</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.editorArea}
          contentContainerStyle={styles.editorContent}
          keyboardShouldPersistTaps="always"
          nestedScrollEnabled
        >
          <BlockEditor
            noteId={noteId}
            rawContent={rawContent}
            availableNoteTitles={availableNoteTitles}
            theme={theme}
            prefs={prefs}
            toolbarIds={toolbarIds}
            isZenMode={isZenMode}
            onChangePrefs={onChangePrefs}
            onChangeToolbar={onChangeToolbar}
            onToggleZenMode={onToggleZenMode}
            onChangeSerialized={onChangeSerialized}
            onPressInternalLink={onPressInternalLink}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    minHeight: 76,
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headingGroup: { flex: 1, minWidth: 0 },
  eyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: 1.1 },
  title: { fontSize: 17, fontWeight: '800', marginTop: 2 },
  subtitle: { fontSize: 10, marginTop: 2 },
  closeButton: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9 },
  closeText: { fontSize: 12, fontWeight: '700' },
  editorArea: { flex: 1 },
  editorContent: { padding: 12, paddingBottom: 28, flexGrow: 1 },
});
