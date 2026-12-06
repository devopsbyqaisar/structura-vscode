import * as vscode from 'vscode';
import * as path from 'path';

/**
 * Manages automatic import statements when code moves between files.
 *
 * All operations are added to a caller-provided WorkspaceEdit, so a complete
 * move (delete from source + insert into target + import fix-up) is applied
 * as ONE edit — a single Ctrl+Z undoes the whole operation, and a failed
 * edit cannot leave a file half-updated.
 *
 * Import management is only performed for TypeScript/JavaScript and Python.
 * For every other language the code is moved without touching imports.
 */
export class ImportManager {
    /**
     * Add an import of `symbolName` — which lives in the file at
     * `sourceFilePath` — into `targetDocument`, as an operation on the
     * provided WorkspaceEdit.
     *
     * Does nothing when the language has no import management or when such
     * an import already exists. When the computed insert position falls
     * inside `avoidRange` (the block the same edit deletes from this
     * document), the import is inserted at the end of that range instead —
     * the top of the remaining content — rather than being skipped.
     */
    public addImportToEdit(
        edit: vscode.WorkspaceEdit,
        targetDocument: vscode.TextDocument,
        symbolName: string,
        sourceFilePath: string,
        avoidRange?: vscode.Range
    ): void {
        const relativePath = this.getRelativePath(targetDocument.uri.fsPath, sourceFilePath);
        const importStatement = this.generateImportStatement(symbolName, relativePath, targetDocument.languageId);

        if (!importStatement) {
            return; // No import management for this language
        }

        if (this.hasImport(targetDocument, symbolName, relativePath)) {
            return; // Already imported — do not add a duplicate
        }

        const existingImports = this.findExistingImports(targetDocument);
        let insertPosition = this.getImportInsertPosition(targetDocument, existingImports);

        if (avoidRange && avoidRange.contains(insertPosition)) {
            // The natural insert spot falls inside the block the same edit is
            // deleting from this document (this happens when the moved symbol
            // sits at the very top of a file with no existing imports).
            // Inserting there would clash with the delete, but skipping the
            // import would leave callers of the moved symbol broken. The end
            // of the deleted block is the top of the remaining content —
            // exactly where the import belongs — so insert there instead.
            insertPosition = avoidRange.end;
        }

        edit.insert(targetDocument.uri, insertPosition, importStatement + '\n');
    }

    /**
     * Generate an import statement based on language.
     * Returns an empty string for languages without import management.
     */
    private generateImportStatement(symbolName: string, relativePath: string, languageId: string): string {
        switch (languageId) {
            case 'typescript':
            case 'javascript':
            case 'typescriptreact':
            case 'javascriptreact':
                return `import { ${symbolName} } from '${relativePath}';`;

            case 'python':
                return `from ${this.toPythonModulePath(relativePath)} import ${symbolName}`;

            default:
                return '';
        }
    }

    /**
     * Convert a relative file path to a Python dotted module path.
     *
     *   './helpers'        -> 'helpers'
     *   './utils/helpers'  -> 'utils.helpers'
     *   '../helpers'       -> '..helpers'   (parent package)
     *   '../../a/b'        -> '...a.b'
     *
     * The previous implementation replaced every '/' with '.', turning
     * './utils/helpers' into the invalid '..utils.helpers'.
     */
    private toPythonModulePath(relativePath: string): string {
        const withoutExtension = relativePath.replace(/\\/g, '/').replace(/\.py$/, '');
        let parentCount = 0;
        const parts: string[] = [];

        for (const segment of withoutExtension.split('/')) {
            if (segment === '..') {
                parentCount++;
            } else if (segment !== '.' && segment !== '') {
                parts.push(segment);
            }
        }

        // One leading dot is the current package; each '..' adds one more.
        const prefix = parentCount > 0 ? '.'.repeat(parentCount + 1) : '';
        return prefix + parts.join('.');
    }

    /**
     * Get the relative path from one file to another, as used in an import
     * statement (forward slashes, no JS/TS file extension).
     */
    private getRelativePath(fromPath: string, toPath: string): string {
        let relative = path.relative(path.dirname(fromPath), toPath).replace(/\\/g, '/');

        // Remove file extension for JS/TS
        relative = relative.replace(/\.(ts|js|tsx|jsx)$/, '');

        // Ensure it starts with ./ or ../
        if (!relative.startsWith('.')) {
            relative = './' + relative;
        }

        return relative;
    }

    /**
     * Check whether the document already imports `symbolName` from the
     * module that `relativePath` points to.
     */
    private hasImport(document: vscode.TextDocument, symbolName: string, relativePath: string): boolean {
        const specifiers = [relativePath, this.toPythonModulePath(relativePath)];
        const lines = document.getText().split('\n');

        for (const line of lines) {
            const trimmed = line.trim();
            if ((trimmed.startsWith('import ') || trimmed.startsWith('from ')) &&
                trimmed.includes(symbolName) &&
                specifiers.some(specifier => specifier.length > 0 && trimmed.includes(specifier))) {
                return true;
            }
        }

        return false;
    }

    /**
     * Find existing import statements in document
     */
    private findExistingImports(document: vscode.TextDocument): number[] {
        const importLines: number[] = [];
        const text = document.getText();
        const lines = text.split('\n');

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            if (line.startsWith('import ') || line.startsWith('from ')) {
                importLines.push(i);
            } else if (line && !line.startsWith('//') && !line.startsWith('/*')) {
                // Stop at first non-import, non-comment line
                break;
            }
        }

        return importLines;
    }

    /**
     * Get position to insert new import
     */
    private getImportInsertPosition(document: vscode.TextDocument, existingImports: number[]): vscode.Position {
        if (existingImports.length > 0) {
            // Insert after last import
            const lastImportLine = existingImports[existingImports.length - 1];
            return new vscode.Position(lastImportLine + 1, 0);
        } else {
            // Insert at top of file
            return new vscode.Position(0, 0);
        }
    }
}
