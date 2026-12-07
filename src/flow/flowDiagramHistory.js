'use strict';

function createHistory(limit = 50) {
  const maxEntries = Number.isInteger(limit) && limit > 0 ? limit : 50;
  const undoStack = [];
  const redoStack = [];

  function encode(value) {
    return JSON.stringify(value);
  }

  return {
    checkpoint(value) {
      undoStack.push(encode(value));
      if (undoStack.length > maxEntries) undoStack.shift();
      redoStack.length = 0;
    },
    undo(current) {
      if (undoStack.length === 0) return null;
      redoStack.push(encode(current));
      return JSON.parse(undoStack.pop());
    },
    redo(current) {
      if (redoStack.length === 0) return null;
      undoStack.push(encode(current));
      if (undoStack.length > maxEntries) undoStack.shift();
      return JSON.parse(redoStack.pop());
    },
    clear() {
      undoStack.length = 0;
      redoStack.length = 0;
    },
    canUndo() { return undoStack.length > 0; },
    canRedo() { return redoStack.length > 0; },
  };
}

module.exports = { createHistory };
