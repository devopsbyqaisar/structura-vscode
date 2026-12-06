# Change Log

All notable changes to the "Structura - Drag & Drop Code Refactor" extension will be documented in this file.

## [4.0.1] - 2026-12-06

### Fixed

- **Import not added when moving a file's first function.** When the moved
  function or class was the first thing in its file and the file had no
  imports yet, the import that remaining code needs was silently skipped,
  leaving the source file with an unresolved call. The import is now added
  at the top of the remaining content.

## [4.0.0] - 2026-12-06

This release is a cleanup and honesty pass: several things earlier versions
advertised did not actually work, and this release either makes them work
or stops advertising them.

### Fixed

- **Context menu commands now work.** "Move Function to...", "Extract to
  New File..." and "Duplicate to File..." previously only showed a success
  message without changing any file. They now perform the operation.
- **Every file appeared twice in the tree.** A duplicate listing loop was
  removed; each open file is now listed once.
- **Same-file moves stripped indentation** (the moved text was trimmed),
  which broke Python code. Moved code now keeps its exact indentation.
- **Cross-file moves are now a single edit.** They were applied as five
  separate edits, so a failure halfway could duplicate or half-move code,
  and one Ctrl+Z undid only the last fragment. A move is now one
  WorkspaceEdit: one undo step, no partial state.
- **Multi-select drags moved the wrong code** for the second and later
  items, because stored symbol ranges went stale after the first move.
  Ranges are now re-resolved before every move.
- **Python files no longer get JavaScript syntax inserted.** Moving a
  Python function to another file used to insert the literal text
  `export ` into it. Non-JS/TS files are now moved unchanged.
- **Python import paths fixed:** `./utils/helpers` was turned into the
  invalid module path `..utils.helpers`; it now produces `utils.helpers`.
- **Import direction corrected:** after a move, the import is added to the
  file that still *calls* the function (the source file), not to the file
  the function moved into.
- Dropping a symbol onto itself or into one of its own children is now
  blocked with a warning instead of corrupting the code.
- Dropping on empty space in the tree no longer silently appends code to
  whatever editor is active.
- Invoking the context-menu commands from the Command Palette now shows
  an explanation instead of an error.

### Removed

- **Smart Undo / Smart Redo, Undo History, Refactoring Insights,
  Organization Scoring, Duplicate Detection and Analyze Workspace** —
  these were declared in the extension manifest but had no working
  implementation in the source code, so invoking them did nothing. The
  commands, the Insights view and their menu entries are removed. (VS
  Code's built-in undo covers Structura moves, now in a single step.)
- **Keyboard shortcuts** Move Up / Down / Top / Bottom
  (`Ctrl+Shift+Up/Down/T/B`) — declared and bound, but never implemented;
  the keybindings are removed.
- Dead code and build artifacts removed from the repository: compiled
  JavaScript without source, old `.vsix` files, an unused provider and
  the unused tree-sitter dependencies.

### Changed

- New extension icon.
- README rewritten to describe only what the extension actually does.

### Corrections to earlier notes

Some features listed in the 2.0.0 and 3.0.0 release notes — Smart
Undo/Redo, Undo History, Refactoring Insights, drag-and-drop animations
and the keyboard move commands — were not present in the released source
code. They have been removed from the package in 4.0.0. The context-menu
commands listed in the 2.0.0 notes (Move Function to..., Extract to New
File..., Duplicate to File...) only became functional in 4.0.0.

---

## [3.0.0] - 2025-12-25

### 🎉 Revolutionary Features

- **Smart Undo/Redo** - Preserves cursor position and operation context
- **Undo History Viewer** - See and select from complete operation history
- **Visual Drag-Drop Animations** - Beautiful drop zone highlighting and success effects
- **Workspace Refactoring Insights** - AI-powered code analysis and suggestions
- **Organization Scoring** - Get a 0-100 score for your codebase quality
- **Duplicate Detection** - Find and identify duplicate functions across files
- **Large File Warnings** - Automatic detection of files >500 lines
- **Statistics Dashboard** - Comprehensive workspace metrics (files, functions, classes)
- **Insights TreeView** - New dedicated panel for refactoring insights

### ✨ Enhanced Features

- **Background Analysis** - Non-blocking workspace scanning
- **Clickable Insights** - Jump directly to problem areas
- **Status Bar Feedback** - Visual feedback during drag operations
- **Flash Animations** - Smooth success animations on drop
- **Multi-Step Undo** - Undo complex operations in one step

### 🔧 Technical Improvements

- Added `undoManager.ts` - Operation tracking with metadata
- Added `animationController.ts` - Visual feedback system
- Added `refactoringAnalyzer.ts` - Code analysis engine
- Added `insightsProvider.ts` - Insights TreeView provider
- Enhanced error handling across all modules
- Improved performance with incremental analysis

### 📊 New Commands

- `structura.smartUndo` - Smart undo with cursor restoration
- `structura.smartRedo` - Smart redo operation
- `structura.showUndoHistory` - View and select from history
- `structura.analyzeWorkspace` - Run workspace analysis
- `structura.openInsight` - Jump to insight location

---

## [2.0.0] - 2024-12-23

### 🎯 New Features

- **Context Menu Support** - Right-click on any function for quick actions
  - Move Function To... - Choose target file
  - Extract to New File... - Create new file with function
  - Duplicate to File... - Copy function to another file
- **Multi-Select** - Select and move multiple functions at once
- **Keyboard Shortcuts** - Quick code movement
  - `Ctrl+Shift+Up` - Move function up
  - `Ctrl+Shift+Down` - Move function down
  - `Ctrl+Shift+T` - Move to top
  - `Ctrl+Shift+B` - Move to bottom
- **Symbol Caching** - Up to 70% faster symbol loading

### ✨ Enhanced Features

- Better TypeScript/JavaScript Support
- Improved Error Handling
- More Reliable Symbol Detection
- Faster Refresh Times

### 🐛 Bug Fixes

- Fixed import path resolution
- Fixed symbol duplication issues
- Improved error messages
- Better handling of large files

### 🔧 Technical

- Added `contextMenuHandler.ts` for context menu operations
- Enhanced `multiFileProvider.ts` with multi-select support
- Added `symbolCache.ts` for performance optimization
- Updated keyboard shortcut implementations

---

## [1.0.0] - 2024-12-17

### 🎯 Initial Release Features

- **Cross-File Drag & Drop** - Move functions between ANY files with direct drag-drop
- **Auto Import/Export** - Automatically handles all import statements and exports
- **Multi-File TreeView** - See your entire workspace structure in one sidebar
- **Same-File Reordering** - Reorganize functions within a single file
- **Universal Language Support** - Works with 12+ programming languages
- **Zero Configuration** - Install and use immediately
- **Safe Refactoring** - Full undo/redo support
- **Offline First** - No external dependencies or API calls

### 🔧 Core Modules

- `multiFileProvider.ts` - Multi-file TreeView + drag-drop controller
- `codeMover.ts` - Cross-file movement logic
- `importManager.ts` - Auto import/export handling
- `workspaceProvider.ts` - Workspace file tracking
- `extension.ts` - Extension entry point

### 🌍 Supported Languages

- TypeScript, JavaScript, TSX, JSX
- Python
- Java
- C#
- C/C++
- PHP
- Ruby
- Go
- Rust
- And more!

---

## Version History Summary

| Version | Date       | Features                              | Status     |
| ------- | ---------- | ------------------------------------- | ---------- |
| 4.0.0   | 2026-12-06 | Honesty fixes, atomic moves, new icon | ✅ Current |
| 3.0.0   | 2025-12-25 | Smart Undo, Animations, Insights      | Released   |
| 2.0.0   | 2024-12-23 | Context Menu, Shortcuts, Caching      | Released   |
| 1.0.0   | 2024-12-17 | Initial Release                       | Released   |
