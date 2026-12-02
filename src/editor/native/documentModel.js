/**
 * Compatibility-first document model for the native Unified Editor.
 * Rich HTML remains opaque source data: this module never parses or rewrites it.
 */

export const UNIFIED_EDITOR_SCHEMA_VERSION = 1;

/**
 * @typedef {Record<string, unknown> & {
 *   id: string;
 *   title: string;
 *   content: string;
 * }} UnifiedEditorNote
 */

/**
 * @param {unknown} value
 * @returns {value is UnifiedEditorNote}
 */
export function isUnifiedEditorNote(value) {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      typeof value.id === 'string' &&
      value.id.trim().length > 0 &&
      typeof value.title === 'string' &&
      typeof value.content === 'string'
  );
}

/**
 * Validates and clones a vault without dropping unknown note properties.
 * @param {unknown} value
 * @returns {UnifiedEditorNote[]}
 */
export function cloneUnifiedEditorVault(value) {
  if (!Array.isArray(value)) {
    throw new TypeError('O cofre do Editor Unificado precisa ser uma lista de notas.');
  }

  const seen = new Set();
  return value.map((note, index) => {
    if (!isUnifiedEditorNote(note)) {
      throw new TypeError(`A nota na posição ${index} possui estrutura inválida.`);
    }
    if (seen.has(note.id)) {
      throw new TypeError(`O cofre contém identificador de nota duplicado: ${note.id}`);
    }
    seen.add(note.id);

    // JSON clone guarantees the same data types accepted by SQLite's JSON payload.
    // The content string is copied byte-for-byte; HTML is not interpreted.
    return JSON.parse(JSON.stringify(note));
  });
}

/**
 * @param {string} serialized
 * @returns {UnifiedEditorNote[]}
 */
export function parseUnifiedEditorVault(serialized) {
  if (typeof serialized !== 'string' || serialized.trim().length === 0) {
    throw new TypeError('O conteúdo do cofre está vazio ou não é texto.');
  }
  let parsed;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new SyntaxError('O conteúdo do cofre não contém JSON válido.');
  }
  return cloneUnifiedEditorVault(parsed);
}

/**
 * @param {unknown} notes
 * @returns {string}
 */
export function serializeUnifiedEditorVault(notes) {
  return JSON.stringify(cloneUnifiedEditorVault(notes));
}

/**
 * Creates a detached, versioned export envelope. This does not change the
 * original vault format used by the existing WebView bridge or SQLite row.
 * @param {unknown} notes
 * @param {number} [exportedAt]
 */
export function createUnifiedEditorExport(notes, exportedAt = Date.now()) {
  if (!Number.isFinite(exportedAt) || exportedAt < 0) {
    throw new TypeError('Data de exportação inválida.');
  }
  return {
    schemaVersion: UNIFIED_EDITOR_SCHEMA_VERSION,
    exportedAt,
    notes: cloneUnifiedEditorVault(notes),
  };
}

/**
 * Accepts either the legacy raw notes array or this module's versioned envelope.
 * Unknown envelope fields are ignored; unknown note fields are preserved.
 * @param {unknown} input
 * @returns {UnifiedEditorNote[]}
 */
export function importUnifiedEditorData(input) {
  if (Array.isArray(input)) return cloneUnifiedEditorVault(input);
  if (
    input &&
    typeof input === 'object' &&
    !Array.isArray(input) &&
    input.schemaVersion === UNIFIED_EDITOR_SCHEMA_VERSION &&
    Array.isArray(input.notes)
  ) {
    return cloneUnifiedEditorVault(input.notes);
  }
  throw new TypeError('Formato de importação do Editor Unificado não reconhecido.');
}

/**
 * A stable equality check for snapshots after validation.
 * @param {unknown} left
 * @param {unknown} right
 */
export function areUnifiedEditorVaultsEqual(left, right) {
  return serializeUnifiedEditorVault(left) === serializeUnifiedEditorVault(right);
}
