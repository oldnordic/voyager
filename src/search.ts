import * as vscode from 'vscode';
import { LlmGrepRunner, SearchResult } from './cliRunner';
import { getBinaryPath } from './platform';
import { existsSync } from 'fs';

/**
 * Search filter options
 */
export interface SearchOptions {
    kind?: string;
    path?: string;
    mode?: 'symbols' | 'references' | 'calls';
}

/**
 * Search result with display metadata
 */
export interface SearchResultItem {
    id: string;
    label: string;
    description?: string;
    kind: vscode.SymbolKind;
    filePath: string;
    line: number;
    column: number;
    score?: number;
    children?: SearchResultItem[];
}

/**
 * Search Panel - Manages llmgrep semantic code search
 */
export class SearchPanel {
    private runner: LlmGrepRunner;
    private currentQuery: string = '';
    private currentOptions: SearchOptions = {};
    private results: SearchResult[] = [];
    private outputChannel: vscode.OutputChannel;

    constructor() {
        const config = vscode.workspace.getConfiguration('voyager');
        const dbPath = config.get<string>('database.path') || '.codemcp/codegraph.db';
        this.runner = new LlmGrepRunner(dbPath);
        this.outputChannel = vscode.window.createOutputChannel('Voyager Search');
    }

    /**
     * Open search input and execute query
     */
    async openSearch(): Promise<void> {
        if (!this.checkBinary()) {
            return;
        }

        // Get search query from user
        const query = await vscode.window.showInputBox({
            placeHolder: 'Enter search query (e.g., "parse", "Token", "handleRequest")',
            prompt: 'Search for symbols in the code graph',
            value: this.currentQuery
        });

        if (!query) {
            return; // User cancelled
        }

        this.currentQuery = query;

        // Ask for optional filters
        await this.promptFilters();

        // Execute search
        await this.executeSearch();
    }

    /**
     * Search for a specific query with options
     */
    async search(query: string, options?: SearchOptions): Promise<void> {
        if (!this.checkBinary()) {
            return;
        }

        this.currentQuery = query;
        this.currentOptions = options || {};
        await this.executeSearch();
    }

    /**
     * Prompt user for search filters
     */
    private async promptFilters(): Promise<void> {
        const config = vscode.workspace.getConfiguration('voyager.search');

        // Kind filter
        const kindOptions = ['Any', 'Function', 'Method', 'Class', 'Struct', 'Enum', 'Trait', 'Variable', 'Constant'];
        const selectedKind = await vscode.window.showQuickPick(kindOptions, {
            placeHolder: 'Filter by symbol kind',
            title: 'Search Kind Filter'
        });

        if (selectedKind && selectedKind !== 'Any') {
            this.currentOptions.kind = selectedKind.toLowerCase();
        } else {
            delete this.currentOptions.kind;
        }

        // Mode filter
        const modeOptions = ['Symbols', 'References', 'Calls'];
        const selectedMode = await vscode.window.showQuickPick(modeOptions, {
            placeHolder: 'Search mode',
            title: 'Search Mode'
        });

        if (selectedMode) {
            const mode = selectedMode.toLowerCase() as 'symbols' | 'references' | 'calls';
            this.currentOptions.mode = mode;
        }
    }

    /**
     * Execute the search query
     */
    private async executeSearch(): Promise<void> {
        const result = this.runner.search(this.currentQuery, this.currentOptions);

        if (!result.success) {
            this.outputChannel.appendLine(`Search failed: ${result.error?.message || 'Unknown error'}`);
            this.outputChannel.show(true);
            vscode.window.showErrorMessage(`Search failed: ${result.error?.message || 'Unknown error'}`);
            this.results = [];
            this.refresh();
            return;
        }

        this.results = result.data || [];
        this.outputChannel.appendLine(`Found ${this.results.length} results for "${this.currentQuery}"`);

        if (this.results.length === 0) {
            vscode.window.showInformationMessage(`No results found for "${this.currentQuery}"`);
        }

        this.refresh();
    }

    /**
     * Get current search results as tree items
     */
    getResults(): SearchResultItem[] {
        return this.results.map((r, index) => this.convertToTreeItem(r, index.toString()));
    }

    /**
     * Get search results grouped by file
     */
    getResultsGroupedByFile(): SearchResultItem[] {
        const grouped = new Map<string, SearchResult[]>();

        for (const result of this.results) {
            if (!grouped.has(result.path)) {
                grouped.set(result.path, []);
            }
            grouped.get(result.path)!.push(result);
        }

        const items: SearchResultItem[] = [];
        let id = 0;

        for (const [filePath, fileResults] of grouped.entries()) {
            const children = fileResults.map(r => this.convertToTreeItem(r, (id++).toString()));
            const fileName = filePath.split('/').pop() || filePath;
            const parentItem: SearchResultItem = {
                id: `file-${id}`,
                label: `${fileName} (${fileResults.length})`,
                description: filePath,
                kind: vscode.SymbolKind.File,
                filePath: filePath,
                line: 0,
                column: 0,
                children: children
            };
            items.push(parentItem);
        }

        return items;
    }

    /**
     * Convert a search result to a tree item
     */
    private convertToTreeItem(result: SearchResult, id: string): SearchResultItem {
        const kind = this.symbolKindFromString(result.kind);

        return {
            id: id,
            label: result.name,
            description: `${result.kind} at line ${result.line}`,
            kind: kind,
            filePath: result.path,
            line: result.line,
            column: result.column,
            score: result.score
        };
    }

    /**
     * Navigate to a search result
     */
    async navigateToResult(item: SearchResultItem): Promise<void> {
        const uri = vscode.Uri.file(item.filePath);
        const position = new vscode.Position(item.line - 1, item.column - 1);

        try {
            const doc = await vscode.workspace.openTextDocument(uri);
            const editor = await vscode.window.showTextDocument(doc);
            editor.selection = new vscode.Selection(position, position);
            editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
        } catch (error) {
            vscode.window.showErrorMessage(`Failed to open ${item.filePath}: ${error}`);
        }
    }

    /**
     * Get current query summary
     */
    getQuerySummary(): string {
        if (!this.currentQuery) {
            return 'No search query';
        }

        let summary = `Query: "${this.currentQuery}"`;

        if (this.currentOptions.kind) {
            summary += ` | Kind: ${this.currentOptions.kind}`;
        }
        if (this.currentOptions.path) {
            summary += ` | Path: ${this.currentOptions.path}`;
        }
        if (this.currentOptions.mode) {
            summary += ` | Mode: ${this.currentOptions.mode}`;
        }

        return summary;
    }

    /**
     * Check if llmgrep binary exists
     */
    private checkBinary(): boolean {
        const llmgrepPath = getBinaryPath('llmgrep');
        if (!existsSync(llmgrepPath)) {
            vscode.window.showErrorMessage(
                `llmgrep binary not found at: ${llmgrepPath}`,
                'Check Binaries'
            );
            return false;
        }
        return true;
    }

    /**
     * Convert kind string to SymbolKind
     */
    private symbolKindFromString(kind: string): vscode.SymbolKind {
        const normalized = kind.toLowerCase();

        switch (normalized) {
            case 'function':
            case 'fn':
                return vscode.SymbolKind.Function;
            case 'method':
                return vscode.SymbolKind.Method;
            case 'class':
                return vscode.SymbolKind.Class;
            case 'struct':
                return vscode.SymbolKind.Struct;
            case 'enum':
                return vscode.SymbolKind.Enum;
            case 'trait':
            case 'interface':
                return vscode.SymbolKind.Interface;
            case 'variable':
            case 'var':
                return vscode.SymbolKind.Variable;
            case 'constant':
            case 'const':
                return vscode.SymbolKind.Constant;
            case 'module':
            case 'mod':
                return vscode.SymbolKind.Module;
            case 'parameter':
            case 'param':
                return vscode.SymbolKind.TypeParameter;
            default:
                return vscode.SymbolKind.Null;
        }
    }

    /**
     * Refresh the search results tree view
     */
    private refresh(): void {
        this._onDidChangeEmitter.fire(undefined);
    }

    /**
     * Event emitter for tree data changes
     */
    private _onDidChangeEmitter = new vscode.EventEmitter<undefined>();
    readonly onDidChangeEmitter = this._onDidChangeEmitter.event;
    readonly onDidChangeTreeData = this._onDidChangeEmitter.event;

    /**
     * Dispose resources
     */
    dispose(): void {
        this.outputChannel.dispose();
    }
}
