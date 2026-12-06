import * as vscode from 'vscode';
import * as path from 'path';
import { CodeMover } from './codeMover';
import { MultiFileItem } from './multiFileProvider';

/**
 * Handlers for the Structura view's right-click commands:
 * Move Function to..., Extract to New File... and Duplicate to File....
 * Each one performs the operation for real via CodeMover.
 */
export class ContextMenuHandler {
    private codeMover: CodeMover;

    constructor() {
        this.codeMover = new CodeMover();
    }

    /**
     * Register all context menu commands
     */
    public registerCommands(context: vscode.ExtensionContext) {
        const moveFunctionCmd = vscode.commands.registerCommand('structura.moveFunctionTo',
            async (item?: MultiFileItem) => {
                await this.moveFunctionTo(item);
            });

        const extractToNewFileCmd = vscode.commands.registerCommand('structura.extractToNewFile',
            async (item?: MultiFileItem) => {
                await this.extractToNewFile(item);
            });

        const duplicateToFileCmd = vscode.commands.registerCommand('structura.duplicateToFile',
            async (item?: MultiFileItem) => {
                await this.duplicateToFile(item);
            });

        context.subscriptions.push(moveFunctionCmd, extractToNewFileCmd, duplicateToFileCmd);
    }

    /**
     * These commands only make sense with a symbol selected in the
     * Structura view. Invoked from the Command Palette, VS Code passes no
     * item at all — explain instead of crashing (the old handlers threw a
     * TypeError in that case).
     */
    private requireSymbolItem(item: MultiFileItem | undefined, action: string): MultiFileItem | undefined {
        if (!item || item.itemType !== 'symbol' || !item.document || !item.symbol) {
            vscode.window.showErrorMessage(
                `Select a function or class in the Structura view first, then choose "${action}".`
            );
            return undefined;
        }
        return item;
    }

    /**
     * Move function to a different file
     */
    private async moveFunctionTo(item: MultiFileItem | undefined) {
        const valid = this.requireSymbolItem(item, 'Move Function to...');
        if (!valid) {
            return;
        }

        const targetFile = await this.promptForTargetFile(valid.document!.uri);
        if (!targetFile) {
            return; // User cancelled
        }

        const targetDocument = await vscode.workspace.openTextDocument(targetFile);
        const success = await this.codeMover.moveSymbol(
            valid.document!,
            targetDocument,
            valid.symbol!,
            undefined // Append at the end of the target file
        );

        if (success) {
            vscode.window.showInformationMessage(
                `Moved ${valid.symbol!.name} to ${path.basename(targetFile.fsPath)}`
            );
            await vscode.window.showTextDocument(targetDocument);
        }
        // On failure CodeMover has already shown the error
    }

    /**
     * Extract selected code to a new file created next to the source file
     */
    private async extractToNewFile(item: MultiFileItem | undefined) {
        const valid = this.requireSymbolItem(item, 'Extract to New File...');
        if (!valid) {
            return;
        }

        const fileName = await vscode.window.showInputBox({
            prompt: 'Enter new file name (with extension)',
            placeHolder: 'e.g., utils.js',
            validateInput: value => {
                if (!value) {
                    return 'File name cannot be empty';
                }
                if (!value.includes('.')) {
                    return 'Please include file extension';
                }
                if (value.includes('/') || value.includes('\\')) {
                    return 'Enter a file name, not a path — the file is created next to the current file';
                }
                return null;
            }
        });

        if (!fileName) {
            return; // User cancelled
        }

        const sourceDocument = valid.document!;
        const newUri = vscode.Uri.file(
            path.join(path.dirname(sourceDocument.uri.fsPath), fileName)
        );

        // Refuse to overwrite an existing file
        try {
            await vscode.workspace.fs.stat(newUri);
            vscode.window.showErrorMessage(`A file named ${fileName} already exists`);
            return;
        } catch {
            // File does not exist — good, we can create it
        }

        await vscode.workspace.fs.writeFile(newUri, new Uint8Array());
        const newDocument = await vscode.workspace.openTextDocument(newUri);

        const success = await this.codeMover.moveSymbol(
            sourceDocument,
            newDocument,
            valid.symbol!,
            undefined
        );

        if (success) {
            vscode.window.showInformationMessage(
                `Extracted ${valid.symbol!.name} to new file: ${fileName}`
            );
            await vscode.window.showTextDocument(newDocument);
        }
    }

    /**
     * Duplicate function to a different file (the original stays in place)
     */
    private async duplicateToFile(item: MultiFileItem | undefined) {
        const valid = this.requireSymbolItem(item, 'Duplicate to File...');
        if (!valid) {
            return;
        }

        const targetFile = await this.promptForTargetFile(valid.document!.uri);
        if (!targetFile) {
            return; // User cancelled
        }

        const targetDocument = await vscode.workspace.openTextDocument(targetFile);
        const success = await this.codeMover.copySymbol(
            valid.document!,
            targetDocument,
            valid.symbol!,
            undefined // Append at the end of the target file
        );

        if (success) {
            vscode.window.showInformationMessage(
                `Duplicated ${valid.symbol!.name} to ${path.basename(targetFile.fsPath)}`
            );
        }
    }

    /**
     * Helper to prompt user for target file selection.
     * Lists the same file types the Structura view itself shows, and never
     * offers the file the symbol already lives in.
     */
    private async promptForTargetFile(exclude?: vscode.Uri): Promise<vscode.Uri | undefined> {
        const files = await vscode.workspace.findFiles(
            '**/*.{js,jsx,ts,tsx,py,java,cs,cpp,go,rs,php,rb}'
        );
        const items = files
            .filter(file => !exclude || file.fsPath !== exclude.fsPath)
            .map(file => ({
                label: vscode.workspace.asRelativePath(file),
                description: file.fsPath,
                file: file
            }));

        const selected = await vscode.window.showQuickPick(items, {
            placeHolder: 'Select target file',
            matchOnDescription: true,
            matchOnDetail: true
        });

        return selected?.file;
    }
}
