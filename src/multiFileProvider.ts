import * as vscode from 'vscode';
import { CodeMover } from './codeMover';
import { SymbolCache } from './symbolCache';

/**
 * Enhanced TreeItem that can represent both files and symbols
 */
export class MultiFileItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState,
        public readonly itemType: 'file' | 'symbol',
        public readonly document?: vscode.TextDocument,
        public readonly symbol?: vscode.DocumentSymbol,
        public readonly children: MultiFileItem[] = []
    ) {
        super(label, collapsibleState);

        if (itemType === 'file') {
            this.iconPath = new vscode.ThemeIcon('file-code');
            this.contextValue = 'file';
            this.description = document ? vscode.workspace.asRelativePath(document.uri) : '';
        } else {
            this.iconPath = symbol ? new vscode.ThemeIcon(this.getSymbolIcon(symbol.kind)) : undefined;
            this.contextValue = 'symbol';
            this.description = symbol ? vscode.SymbolKind[symbol.kind] : '';
        }
    }

    private getSymbolIcon(kind: vscode.SymbolKind): string {
        switch (kind) {
            case vscode.SymbolKind.Function: return 'symbol-function';
            case vscode.SymbolKind.Class: return 'symbol-class';
            case vscode.SymbolKind.Method: return 'symbol-method';
            case vscode.SymbolKind.Property: return 'symbol-property';
            case vscode.SymbolKind.Variable: return 'symbol-variable';
            case vscode.SymbolKind.Constant: return 'symbol-constant';
            default: return 'symbol-misc';
        }
    }
}

/**
 * Multi-file TreeView provider with cross-file drag-drop support.
 * The tree shows the code files that are currently OPEN in the editor.
 */
export class MultiFileProvider implements vscode.TreeDataProvider<MultiFileItem>, vscode.TreeDragAndDropController<MultiFileItem> {

    private _onDidChangeTreeData: vscode.EventEmitter<MultiFileItem | undefined | null | void> = new vscode.EventEmitter<MultiFileItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<MultiFileItem | undefined | null | void> = this._onDidChangeTreeData.event;

    public readonly dragMimeTypes = ['application/vnd.code.tree.multifileitem'];
    public readonly dropMimeTypes = ['application/vnd.code.tree.multifileitem'];

    private codeMover: CodeMover;
    private trackedDocuments: Map<string, vscode.TextDocument> = new Map();
    private symbolCache: SymbolCache;

    constructor() {
        this.codeMover = new CodeMover();
        this.symbolCache = SymbolCache.getInstance();
        this.initializeTracking();
    }

    private initializeTracking(): void {
        // Track all open text documents
        vscode.workspace.textDocuments.forEach(doc => {
            if (this.isCodeFile(doc)) {
                this.trackedDocuments.set(doc.uri.fsPath, doc);
            }
        });

        // Listen for document opens
        vscode.workspace.onDidOpenTextDocument(doc => {
            if (this.isCodeFile(doc)) {
                this.trackedDocuments.set(doc.uri.fsPath, doc);
                this.refresh();
            }
        });

        // Listen for document closes
        vscode.workspace.onDidCloseTextDocument(doc => {
            this.trackedDocuments.delete(doc.uri.fsPath);
            this.refresh();
        });
    }

    private isCodeFile(doc: vscode.TextDocument): boolean {
        const ext = doc.fileName.split('.').pop()?.toLowerCase();
        return ['ts', 'js', 'tsx', 'jsx', 'py', 'java', 'cs', 'cpp', 'go', 'rs', 'php', 'rb'].includes(ext || '');
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: MultiFileItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: MultiFileItem): Promise<MultiFileItem[]> {
        if (!element) {
            // Root level: one item per tracked (open) file. Every file is
            // listed exactly once — the old code ran a second unconditional
            // loop that pushed every file again with empty children, so each
            // file appeared twice in the tree.
            const fileItems: MultiFileItem[] = [];

            for (const doc of this.trackedDocuments.values()) {
                let symbols = this.symbolCache.get(doc.uri, doc.version);
                if (!symbols) {
                    symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[]>(
                        'vscode.executeDocumentSymbolProvider',
                        doc.uri
                    ) ?? [];
                    if (symbols.length > 0) {
                        this.symbolCache.set(doc.uri, doc.version, symbols);
                    }
                }

                // Files with no symbols are listed too (empty), so they stay
                // available as drop targets. Children are built with the same
                // mapSymbolsToItems() as the expansion path, so nested
                // symbols (e.g. methods in a class) look identical either way.
                fileItems.push(new MultiFileItem(
                    doc.fileName.split(/[\\/]/).pop() || 'Untitled',
                    vscode.TreeItemCollapsibleState.Collapsed,
                    'file',
                    doc,
                    undefined,
                    this.mapSymbolsToItems(symbols, doc)
                ));
            }

            return fileItems.sort((a, b) => a.label.localeCompare(b.label));
        }

        if (element.itemType === 'file' && element.document) {
            // File level: show symbols
            const symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[]>(
                'vscode.executeDocumentSymbolProvider',
                element.document.uri
            );

            if (!symbols || symbols.length === 0) {
                return [];
            }

            return this.mapSymbolsToItems(symbols, element.document);
        }

        if (element.itemType === 'symbol' && element.children) {
            // Symbol level: show children
            return element.children;
        }

        return [];
    }

    private mapSymbolsToItems(symbols: vscode.DocumentSymbol[], document: vscode.TextDocument): MultiFileItem[] {
        return symbols.map(symbol => {
            const children = this.mapSymbolsToItems(symbol.children, document);
            return new MultiFileItem(
                symbol.name,
                children.length > 0 ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None,
                'symbol',
                document,
                symbol,
                children
            );
        });
    }

    /**
     * Re-resolve a symbol against the CURRENT document, by asking the
     * language server again and matching by name and kind (nearest to the
     * previously known line when there are several matches).
     *
     * Tree items hold ranges captured when the tree was rendered. After any
     * move, the document has changed and every stored range is stale — the
     * old drop handler used them anyway, so the second and later items of a
     * multi-select drag moved whatever text now sat at the old coordinates.
     * handleDrop therefore re-resolves every source and target symbol
     * immediately before moving it.
     */
    private async resolveSymbol(
        document: vscode.TextDocument,
        symbol: vscode.DocumentSymbol
    ): Promise<vscode.DocumentSymbol | undefined> {
        const symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[]>(
            'vscode.executeDocumentSymbolProvider',
            document.uri
        );
        if (!symbols) {
            return undefined;
        }

        const flat: vscode.DocumentSymbol[] = [];
        const collect = (list: vscode.DocumentSymbol[]) => {
            for (const entry of list) {
                flat.push(entry);
                collect(entry.children);
            }
        };
        collect(symbols);

        const candidates = flat.filter(entry => entry.name === symbol.name && entry.kind === symbol.kind);
        if (candidates.length === 0) {
            return undefined;
        }

        candidates.sort((a, b) =>
            Math.abs(a.range.start.line - symbol.range.start.line) -
            Math.abs(b.range.start.line - symbol.range.start.line)
        );
        return candidates[0];
    }

    // Drag and Drop Implementation

    public async handleDrag(source: MultiFileItem[], dataTransfer: vscode.DataTransfer, token: vscode.CancellationToken): Promise<void> {
        // Handle both single and multi-item drag
        if (source && source.length > 0) {
            dataTransfer.set('application/vnd.code.tree.multifileitem', new vscode.DataTransferItem(source));
        }
        return Promise.resolve();
    }

    public async handleDrop(target: MultiFileItem | undefined, dataTransfer: vscode.DataTransfer, token: vscode.CancellationToken): Promise<void> {
        const transferItem = dataTransfer.get('application/vnd.code.tree.multifileitem');
        if (!transferItem) {
            return;
        }

        const sourceItems: MultiFileItem[] = Array.isArray(transferItem.value)
            ? transferItem.value
            : [transferItem.value];

        if (sourceItems.length === 0) {
            return;
        }

        // Determine the drop target. Dropping on empty tree space used to
        // silently append the code to whatever editor happened to be active;
        // it now does nothing and says why.
        if (!target) {
            vscode.window.showWarningMessage('Drop on a file or a symbol in the Structura view to move code there');
            return;
        }

        let targetDocument: vscode.TextDocument | undefined;
        let targetSymbol: vscode.DocumentSymbol | undefined; // undefined = append at end of target file

        if (target.itemType === 'file' && target.document) {
            targetDocument = target.document;
        } else if (target.itemType === 'symbol' && target.document && target.symbol) {
            targetDocument = target.document;
            targetSymbol = target.symbol;
        } else {
            vscode.window.showWarningMessage('Invalid drop target');
            return;
        }

        let movedCount = 0;

        // Process each source item, re-resolving ranges before every move
        // (see resolveSymbol) so multi-select drags stay correct.
        for (const sourceItem of sourceItems) {
            if (!sourceItem.document || !sourceItem.symbol) {
                continue;
            }

            const sourceDocument = sourceItem.document;
            const freshSource = await this.resolveSymbol(sourceDocument, sourceItem.symbol);
            if (!freshSource) {
                vscode.window.showWarningMessage(
                    `Skipped ${sourceItem.symbol.name}: it could not be found in ${sourceDocument.fileName.split(/[\\/]/).pop()} anymore`
                );
                continue;
            }

            let targetPosition: vscode.Position | undefined;
            if (targetSymbol) {
                const freshTarget = await this.resolveSymbol(targetDocument, targetSymbol);
                if (!freshTarget) {
                    vscode.window.showWarningMessage('The drop target could not be found anymore');
                    continue;
                }
                targetPosition = freshTarget.range.start;

                // Guard: a symbol cannot be dropped onto itself or into one
                // of its own descendants (the old code happily duplicated or
                // deleted code in that case).
                if (sourceDocument.uri.fsPath === targetDocument.uri.fsPath &&
                    (targetPosition.isEqual(freshSource.range.start) ||
                        (targetPosition.isAfter(freshSource.range.start) &&
                            targetPosition.isBefore(freshSource.range.end)))) {
                    vscode.window.showWarningMessage(
                        `Cannot move ${freshSource.name} onto itself or into itself`
                    );
                    continue;
                }
            }

            const isSameFile = sourceDocument.uri.fsPath === targetDocument.uri.fsPath;
            const success = isSameFile
                ? await this.moveSameFile(sourceDocument, freshSource, targetPosition)
                : await this.moveCrossFile(sourceDocument, freshSource, targetDocument, targetPosition);

            if (success) {
                movedCount++;
            }

            // Invalidate cache for affected files
            this.symbolCache.invalidate(sourceDocument.uri);
            this.symbolCache.invalidate(targetDocument.uri);
        }

        if (movedCount > 0) {
            vscode.window.showInformationMessage(
                movedCount === 1 ? 'Code moved successfully' : `Moved ${movedCount} items`
            );
        }

        this.refresh();
    }

    /**
     * Reorder a symbol within its own file as a single WorkspaceEdit.
     *
     * All operations in one edit are applied against the original document
     * coordinates, so no manual line adjustment is needed (the old code
     * adjusted ranges by hand and was off by one in the move-up branch).
     * The moved text keeps its exact indentation via CodeMover.extractBlock
     * instead of being trim()-ed, and using a WorkspaceEdit (instead of an
     * editor edit) means the user's editor focus is not stolen.
     */
    private async moveSameFile(
        document: vscode.TextDocument,
        symbol: vscode.DocumentSymbol,
        targetPosition: vscode.Position | undefined
    ): Promise<boolean> {
        const { text, deleteRange } = this.codeMover.extractBlock(document, symbol.range);

        if (targetPosition) {
            const strictlyInside = targetPosition.isAfter(deleteRange.start) &&
                targetPosition.isBefore(deleteRange.end);
            if (strictlyInside || targetPosition.isEqual(symbol.range.start)) {
                vscode.window.showWarningMessage(`Cannot move ${symbol.name} onto itself or into itself`);
                return false;
            }
        }

        const edit = new vscode.WorkspaceEdit();
        edit.delete(document.uri, deleteRange);

        const insert = this.codeMover.buildInsert(document, targetPosition, text);
        if (!targetPosition &&
            insert.position.isAfter(deleteRange.start) &&
            insert.position.isBeforeOrEqual(deleteRange.end)) {
            // Appending a block that is already the last one in its file:
            // the insert would land inside the deleted range — a no-op.
            return true;
        }
        edit.insert(document.uri, insert.position, insert.text);

        try {
            return await vscode.workspace.applyEdit(edit);
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to move code: ${error}`);
            return false;
        }
    }

    private async moveCrossFile(
        sourceDocument: vscode.TextDocument,
        symbol: vscode.DocumentSymbol,
        targetDocument: vscode.TextDocument,
        targetPosition: vscode.Position | undefined
    ): Promise<boolean> {
        const success = await this.codeMover.moveSymbol(
            sourceDocument,
            targetDocument,
            symbol,
            targetPosition
        );

        if (success) {
            // Open target file to show the result
            await vscode.window.showTextDocument(targetDocument);
        }
        return success;
    }

    public dispose(): void {
        // Cleanup if needed
    }
}
