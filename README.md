# Structura - Drag & Drop Code Refactor

<div align="center">

![Structura Icon](images/icon.png)

**Reorder and move functions and classes by dragging them in the sidebar.**

[![VS Code Marketplace](https://img.shields.io/badge/VS%20Code-Marketplace-blue?style=flat-square&logo=visual-studio-code)](https://marketplace.visualstudio.com/items?itemName=ByQaisar.structura-code-reorder)
[![GitHub](https://img.shields.io/badge/GitHub-Repository-181717?style=flat-square&logo=github)](https://github.com/devopsbyqaisar/structura-vscode)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](https://github.com/devopsbyqaisar/structura-vscode/blob/main/LICENSE)
[![Version](https://img.shields.io/badge/Version-4.0.0-orange?style=flat-square)](https://github.com/devopsbyqaisar/structura-vscode/blob/main/CHANGELOG.md)

</div>

---

![Structura demo](https://github.com/devopsbyqaisar/structura-vscode/raw/HEAD/images/demo.gif)

## What it does

Structura shows the symbols (functions, classes, methods) of your **open** files in a sidebar tree, and lets you reorganise them with the mouse instead of cut and paste:

- **Drag within a file** to reorder functions and classes. The moved code keeps its exact indentation.
- **Drag to another file** to move a function or class there. The whole move is a single edit, so one `Ctrl+Z` undoes all of it.
- **Right-click a symbol** for three commands:
  - **Move Function to...** — pick a file, the symbol is moved to the end of it.
  - **Extract to New File...** — create a new file next to the current one and move the symbol into it.
  - **Duplicate to File...** — copy the symbol's code into another file, leaving the original in place.
- **Multi-select** (`Ctrl`/`Cmd`+click) and drag several symbols at once.
- **Automatic imports** for TypeScript/JavaScript and Python: if code left behind in the source file still calls the moved function, an import for it is added to the source file automatically. For JavaScript/TypeScript, the moved code is exported in its new file when needed. For other languages the code is moved as-is, without import changes.

Every move goes through VS Code's standard undo, and Structura never modifies a file without an edit you can undo.

## How to use

1. Open one or more code files.
2. Click the **Structura** icon in the Activity Bar (left sidebar). The tree lists your open files; expand a file to see its functions and classes.
3. Drag a symbol:
   - onto another symbol to insert before it,
   - onto a file to append it at the end of that file,
   - within the same file to reorder.
4. Or right-click a symbol and use **Move Function to...**, **Extract to New File...** or **Duplicate to File...**.
5. Use the **Refresh** button in the view title if the tree is out of date.

### Example: same-file reordering

**Before:**

```typescript
// utils.ts
function thirdFunction() {
  return 3;
}
function firstFunction() {
  return 1;
}
function secondFunction() {
  return 2;
}
```

Drag `firstFunction` above `thirdFunction`:

**After:**

```typescript
// utils.ts
function firstFunction() {
  return 1;
}
function thirdFunction() {
  return 3;
}
function secondFunction() {
  return 2;
}
```

### Example: cross-file move with automatic import

**Before:**

```typescript
// fileA.ts
export function helperFunction() {
  return "I'm a helper";
}

function mainFunction() {
  console.log(helperFunction());
}
```

```typescript
// fileB.ts
function anotherFunction() {
  console.log("Another");
}
```

Drag `helperFunction` from fileA to fileB (or right-click → **Move Function to...**):

**After:**

```typescript
// fileA.ts — the import is added because mainFunction still calls it
import { helperFunction } from "./fileB";

function mainFunction() {
  console.log(helperFunction());
}
```

```typescript
// fileB.ts
function anotherFunction() {
  console.log("Another");
}

export function helperFunction() {
  return "I'm a helper";
}
```

## Supported languages

The tree and drag & drop work for files with these extensions, as long as the language has a symbol provider in VS Code (most built-in and extension languages do):

- TypeScript (`.ts`, `.tsx`), JavaScript (`.js`, `.jsx`)
- Python (`.py`)
- Java (`.java`), C# (`.cs`), C++ (`.cpp`), Go (`.go`), Rust (`.rs`), PHP (`.php`), Ruby (`.rb`)

Automatic import handling applies to **TypeScript/JavaScript and Python only**. In the other languages above, code is moved without changing imports.

## Commands

| Command                    | Where                                       |
| -------------------------- | ------------------------------------------- |
| Move Function to...        | Right-click a symbol in the Structura view  |
| Extract to New File...     | Right-click a symbol in the Structura view  |
| Duplicate to File...       | Right-click a symbol in the Structura view  |
| Refresh                    | Structura view title bar                    |

## Privacy

Structura has **no telemetry and makes no network calls**. Your code never leaves your machine; everything runs locally inside VS Code.

## Requirements

- VS Code 1.74.0 or higher

## Installation

1. Open VS Code
2. Go to Extensions (`Ctrl+Shift+X`)
3. Search for "**Structura**"
4. Click **Install**

Or install from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=ByQaisar.structura-code-reorder).

## Feedback & support

- Found a bug? [Open an issue](https://github.com/devopsbyqaisar/structura-vscode/issues)
- Have a feature request? [Submit it here](https://github.com/devopsbyqaisar/structura-vscode/issues)

## License

This project is licensed under the **MIT License** — see the [LICENSE](https://github.com/devopsbyqaisar/structura-vscode/blob/main/LICENSE) file for details.

## Developer

Created by [Qaisar Rafique](https://github.com/devopsbyqaisar) — repository: [github.com/devopsbyqaisar/structura-vscode](https://github.com/devopsbyqaisar/structura-vscode)

See the [Changelog](CHANGELOG.md) for version history.
