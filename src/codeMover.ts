import * as vscode from 'vscode';
import { ImportManager } from './importManager';

const JS_TS_LANGUAGES = ['typescript', 'javascript', 'typescriptreact', 'javascriptreact'];
const IMPORT_MANAGED_LANGUAGES = [...JS_TS_LANGUAGES, 'python'];

/**
 * Symbol kinds that may legally carry an `export` prefix when their code is
 * placed at the top level of a JS/TS module. Methods, properties and other
 * nested symbols are never prefixed.
 */
const EXPORTABLE_KINDS: vscode.SymbolKind[] = [
    vscode.SymbolKind.Function,
    vscode.SymbolKind.Class,
    vscode.SymbolKind.Interface,
    vscode.SymbolKind.Variable,
    vscode.SymbolKind.Constant,
    vscode.SymbolKind.Enum
];

/**
 * Handles moving code between files.
 *
 * Every operation is built as ONE vscode.WorkspaceEdit and applied once:
 * a cross-file move is a single undo step (one Ctrl+Z reverses the whole
 * move), and a failed edit cannot leave code duplicated or half-moved.
 */
export class CodeMover {
    private importManager: ImportManager;

    constructor() {
        this.importManager = new ImportManager();
    }

    /**
     * Extract a symbol's code as whole lines whenever the symbol spans whole
     * lines, preserving the original indentation exactly (no trim() — the old
     * code stripped the first line's indentation, which is fatal in Python).
     *
     * Also returns the range to delete: the block's lines plus the following
     * line break, so no empty line is left behind (or, for a block at the end
     * of the file, the preceding line break instead).
     */
    public extractBlock(
        document: vscode.TextDocument,
        range: vscode.Range
    ): { text: string; deleteRange: vscode.Range } {
        const startLine = document.lineAt(range.start.line);
        const endLine = document.lineAt(range.end.line);

        // Expand to full lines only when the rest of those lines is blank —
        // a symbol that shares its line with other code keeps its exact range.
        const prefix = startLine.text.substring(0, range.start.character);
        const suffix = endLine.text.substring(range.end.character);
        const blockStart = prefix.trim() === ''
            ? new vscode.Position(range.start.line, 0)
            : range.start;
        const blockEnd = suffix.trim() === ''
            ? endLine.range.end
            : range.end;
        const blockRange = new vscode.Range(blockStart, blockEnd);

        const text = document.getText(blockRange).replace(/\s+$/, '');

        let deleteRange = blockRange;
        if (blockStart.character === 0) {
            if (range.end.line < document.lineCount - 1) {
                // Swallow the line break after the block
                deleteRange = new vscode.Range(blockStart, endLine.rangeIncludingLineBreak.end);
            } else if (range.start.line > 0) {
                // Last block in the file: swallow the line break before it
                deleteRange = new vscode.Range(
                    document.lineAt(range.start.line - 1).range.end,
                    blockEnd
                );
            }
        }

        return { text, deleteRange };
    }

    /**
     * Compute the position and text for inserting a block of code.
     *
     * With a target position, the block is inserted there followed by a
     * blank line (used when dropping onto a symbol: insert before it).
     * Without one, the block is appended at the end of the document.
     */
    public buildInsert(
        document: vscode.TextDocument,
        targetPosition: vscode.Position | undefined,
        blockText: string
    ): { position: vscode.Position; text: string } {
        if (targetPosition) {
            return { position: targetPosition, text: blockText + '\n\n' };
        }

        const lastLine = document.lineAt(document.lineCount - 1);
        if (lastLine.text.trim().length === 0) {
            return {
                position: new vscode.Position(lastLine.lineNumber, 0),
                text: blockText + '\n'
            };
        }
        return { position: lastLine.range.end, text: '\n\n' + blockText + '\n' };
    }

    /**
     * Move a symbol (function/class) from one file to another.
     *
     * `targetPosition` undefined means: append at the end of the target file.
     *
     * Import behaviour (TypeScript/JavaScript and Python only): if code
     * remaining in the source file still references the moved symbol, an
     * import of the symbol from its new home is added to the source file.
     * For JS/TS the moved code is also exported in the target file when it
     * is a top-level declaration that is not exported yet. Other languages
     * are moved as-is, with no import changes.
     */
    public async moveSymbol(
        sourceDocument: vscode.TextDocument,
        targetDocument: vscode.TextDocument,
        symbol: vscode.DocumentSymbol,
        targetPosition: vscode.Position | undefined
    ): Promise<boolean> {
        try {
            if (sourceDocument.uri.fsPath === targetDocument.uri.fsPath) {
                return false; // Same-file moves are handled by the tree provider
            }

            const { text, deleteRange } = this.extractBlock(sourceDocument, symbol.range);
            const edit = new vscode.WorkspaceEdit();

            // 1. Insert the code into the target file
            const insertText = this.prepareForTarget(text, symbol, targetDocument.languageId);
            const insert = this.buildInsert(targetDocument, targetPosition, insertText);
            edit.insert(targetDocument.uri, insert.position, insert.text);

            // 2. Delete the code from the source file
            edit.delete(sourceDocument.uri, deleteRange);

            // 3. If the source file still references the symbol, import it
            //    back from the file it moved to
            if (IMPORT_MANAGED_LANGUAGES.includes(sourceDocument.languageId) &&
                this.isStillReferenced(sourceDocument, deleteRange, symbol.name)) {
                this.importManager.addImportToEdit(
                    edit,
                    sourceDocument,
                    symbol.name,
                    targetDocument.uri.fsPath,
                    deleteRange
                );
            }

            // One applyEdit for the whole move: a single undo step, and no
            // partial state if anything fails.
            const applied = await vscode.workspace.applyEdit(edit);
            if (!applied) {
                vscode.window.showErrorMessage(`Failed to move ${symbol.name}: the edit was rejected`);
            }
            return applied;
        } catch (error) {
            console.error('Error moving symbol:', error);
            vscode.window.showErrorMessage(`Failed to move code: ${error}`);
            return false;
        }
    }

    /**
     * Copy a symbol's code into another file, leaving the original in place.
     * The copy is inserted exactly as written (no export or import changes).
     *
     * `targetPosition` undefined means: append at the end of the target file.
     */
    public async copySymbol(
        sourceDocument: vscode.TextDocument,
        targetDocument: vscode.TextDocument,
        symbol: vscode.DocumentSymbol,
        targetPosition: vscode.Position | undefined
    ): Promise<boolean> {
        try {
            const { text } = this.extractBlock(sourceDocument, symbol.range);
            const edit = new vscode.WorkspaceEdit();
            const insert = this.buildInsert(targetDocument, targetPosition, text);
            edit.insert(targetDocument.uri, insert.position, insert.text);

            const applied = await vscode.workspace.applyEdit(edit);
            if (!applied) {
                vscode.window.showErrorMessage(`Failed to copy ${symbol.name}: the edit was rejected`);
            }
            return applied;
        } catch (error) {
            console.error('Error copying symbol:', error);
            vscode.window.showErrorMessage(`Failed to copy code: ${error}`);
            return false;
        }
    }

    /**
     * Prepare moved code for its new file. For JS/TS only, a top-level
     * declaration that is not exported yet gets an `export` prefix so it can
     * be imported from its new home. Non-JS/TS files are returned unchanged —
     * the old code inserted the literal text `export ` into Python, Java,
     * Go and every other language (B-8). Decorated declarations are left
     * alone, since `export @decorator ...` would be invalid syntax.
     */
    private prepareForTarget(text: string, symbol: vscode.DocumentSymbol, languageId: string): string {
        if (!JS_TS_LANGUAGES.includes(languageId)) {
            return text;
        }
        if (!EXPORTABLE_KINDS.includes(symbol.kind)) {
            return text;
        }

        const bodyStart = text.length - text.trimStart().length; // leading whitespace width
        const body = text.substring(bodyStart);
        if (body.startsWith('export ') || body.startsWith('export default') || body.startsWith('@')) {
            return text;
        }

        return text.substring(0, bodyStart) + 'export ' + body;
    }

    /**
     * Does the source document still mention the symbol name outside the
     * block being deleted? (Matches in comments/strings count too — adding
     * an unnecessary import is harmless compared to a missing one.)
     */
    private isStillReferenced(
        document: vscode.TextDocument,
        deleteRange: vscode.Range,
        symbolName: string
    ): boolean {
        const fullText = document.getText();
        const startOffset = document.offsetAt(deleteRange.start);
        const endOffset = document.offsetAt(deleteRange.end);
        const remaining = fullText.substring(0, startOffset) + fullText.substring(endOffset);

        const escaped = symbolName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`\\b${escaped}\\b`).test(remaining);
    }
}
