import * as vscode from 'vscode';
import { checkBinaries, getBinaryInfo, getPlatformDisplayName, getCurrentPlatform, Platform } from './platform';
import { MonitorPanel, WatcherState } from './monitor';
import { SearchPanel, SearchResultItem, SearchOptions } from './search';
import { CfgPanel, CfgViewMode } from './cfg';
import { RenamePanel } from './rename';
import { MagellanRunner, SpliceRunner } from './cliRunner';

/**
 * Voyager - Code Intelligence for SQLiteGraph
 *
 * VSCode extension wrapper for:
 * - Magellan: Code indexing and watch mode
 * - llmgrep: Semantic code search
 * - Mirage: CFG analysis and path enumeration
 * - splice: Span-safe refactoring
 */

export function activate(context: vscode.ExtensionContext) {
    console.log('Voyager is activating...');

    const platform = getCurrentPlatform();
    console.log(`Running on: ${getPlatformDisplayName()}`);

    // Register commands
    const monitorPanel = new MonitorPanel();
    const searchPanel = new SearchPanel();
    const cfgPanel = new CfgPanel();
    const renamePanel = new RenamePanel();
    context.subscriptions.push(monitorPanel, searchPanel, cfgPanel, renamePanel);
    registerCommands(context, monitorPanel, searchPanel, cfgPanel, renamePanel);

    // Register tree views
    registerTreeViews(context, monitorPanel, searchPanel);

    // Check binaries on activation (but don't block)
    checkAndNotifyBinaries();

    console.log('Voyager activated successfully!');
}

export function deactivate() {
    console.log('Voyager deactivated.');
}

/**
 * Check binaries and show notification if any are missing
 */
async function checkAndNotifyBinaries(): Promise<void> {
    const info = await getBinaryInfo();
    const missing = info.filter(b => !b.exists);

    if (missing.length > 0) {
        const missingNames = missing.map(b => b.tool).join(', ');
        vscode.window.showWarningMessage(
            `Voyager: Missing CLI tools: ${missingNames}`,
            'Install Instructions',
            'Use System PATH'
        ).then(selection => {
            if (selection === 'Install Instructions') {
                vscode.env.openExternal(vscode.Uri.parse('https://github.com/oldnordic/voyager#prerequisites'));
            } else if (selection === 'Use System PATH') {
                vscode.workspace.getConfiguration('voyager').update('bundledBinaries', false);
            }
        });
    }
}

/**
 * Register all VSCode commands
 */
function registerCommands(
    context: vscode.ExtensionContext,
    monitorPanel: MonitorPanel,
    searchPanel: SearchPanel,
    cfgPanel: CfgPanel,
    renamePanel: RenamePanel
): void {
    // Monitor commands
    const startMonitor = vscode.commands.registerCommand(
        'voyager.monitor.start',
        async () => {
            const platform = getPlatformDisplayName();
            vscode.window.showInformationMessage(`Starting Magellan watcher on ${platform}...`);
            await monitorPanel.startWatcher();
        }
    );

    const stopMonitor = vscode.commands.registerCommand(
        'voyager.monitor.stop',
        async () => {
            vscode.window.showInformationMessage('Stopping Magellan watcher...');
            await monitorPanel.stopWatcher();
        }
    );

    // Search command
    const openSearch = vscode.commands.registerCommand(
        'voyager.search.open',
        async () => {
            await searchPanel.openSearch();
        }
    );

    // CFG command
    const openCfg = vscode.commands.registerCommand(
        'voyager.cfg.open',
        async () => {
            await cfgPanel.openCfg();
        }
    );

    // CFG mode switch commands
    const cfgGraph = vscode.commands.registerCommand(
        'voyager.cfg.graph',
        async () => {
            await cfgPanel.switchMode(CfgViewMode.Graph);
        }
    );

    const cfgPaths = vscode.commands.registerCommand(
        'voyager.cfg.paths',
        async () => {
            await cfgPanel.switchMode(CfgViewMode.Paths);
        }
    );

    const cfgDominators = vscode.commands.registerCommand(
        'voyager.cfg.dominators',
        async () => {
            await cfgPanel.switchMode(CfgViewMode.Dominators);
        }
    );

    const cfgLoops = vscode.commands.registerCommand(
        'voyager.cfg.loops',
        async () => {
            await cfgPanel.switchMode(CfgViewMode.Loops);
        }
    );

    // Rename command
    const renameSymbol = vscode.commands.registerCommand(
        'voyager.rename.symbol',
        async () => {
            await renamePanel.openRename();
        }
    );

    // Quick rename command (from cursor)
    const quickRename = vscode.commands.registerCommand(
        'voyager.rename.quick',
        async () => {
            await renamePanel.quickRename();
        }
    );

    // Check binaries command
    const checkBinariesCommand = vscode.commands.registerCommand(
        'voyager.binaries.check',
        async () => {
            const info = await getBinaryInfo();
            const allExist = info.every(b => b.exists);

            let message = 'Binary Status:\n\n';
            for (const bin of info) {
                const status = bin.exists ? '✓' : '✗';
                const version = bin.version ? ` (${bin.version})` : '';
                message += `${status} ${bin.tool}${version}\n`;
                message += `  Path: ${bin.path}\n`;
            }

            if (allExist) {
                vscode.window.showInformationMessage(message, 'OK');
            } else {
                vscode.window.showWarningMessage(message, 'OK');
            }
        }
    );

    // Search by kind command
    const searchByKind = vscode.commands.registerCommand(
        'voyager.search.byKind',
        async () => {
            const kinds = ['Function', 'Method', 'Class', 'Struct', 'Enum', 'Trait', 'Variable', 'Constant', 'Any'];
            const selected = await vscode.window.showQuickPick(kinds, {
                placeHolder: 'Select symbol kind',
                title: 'Search by Kind'
            });
            if (selected && selected !== 'Any') {
                await searchPanel.search('', { kind: selected.toLowerCase() });
            } else if (selected === 'Any') {
                await searchPanel.search('', {});
            }
        }
    );

    // Search by path command
    const searchByPath = vscode.commands.registerCommand(
        'voyager.search.byPath',
        async () => {
            const path = await vscode.window.showInputBox({
                placeHolder: './src or src/module.rs',
                prompt: 'Enter path to search in'
            });
            if (path) {
                await searchPanel.search('*', { path });
            }
        }
    );

    // Search references command
    const searchReferences = vscode.commands.registerCommand(
        'voyager.search.references',
        async () => {
            const query = await vscode.window.showInputBox({
                placeHolder: 'symbol_name',
                prompt: 'Enter symbol name to find references'
            });
            if (query) {
                await searchPanel.search(query, { mode: 'references' });
            }
        }
    );

    // Search calls command
    const searchCalls = vscode.commands.registerCommand(
        'voyager.search.calls',
        async () => {
            const query = await vscode.window.showInputBox({
                placeHolder: 'function_name',
                prompt: 'Enter function to find call graph'
            });
            if (query) {
                await searchPanel.search(query, { mode: 'calls' });
            }
        }
    );

    // Create Magellan runner for graph commands
    const config = vscode.workspace.getConfiguration('voyager');
    const dbPath = config.get<string>('database.path') || '.codemcp/codegraph.db';
    const magellan = new MagellanRunner(dbPath);

    // Magellan find command
    const magellanFind = vscode.commands.registerCommand(
        'voyager.magellan.find',
        async () => {
            const symbolName = await vscode.window.showInputBox({
                placeHolder: 'symbol_name',
                prompt: 'Enter symbol name to find'
            });
            if (!symbolName) return;

            const result = magellan.find(symbolName);
            if (!result.success) {
                vscode.window.showErrorMessage(`Find failed: ${result.error?.message}`);
                return;
            }

            if (result.data && result.data.length > 0) {
                const items = result.data.map(s => ({
                    label: s.name,
                    description: `${s.kind} at ${s.path}:${s.line}`,
                    detail: s.path,
                    symbol: s
                }));

                const selected = await vscode.window.showQuickPick(items, {
                    placeHolder: `Found ${result.data.length} symbols`,
                    title: 'Find Results'
                });

                if (selected) {
                    const uri = vscode.Uri.file(selected.symbol.path);
                    const doc = await vscode.workspace.openTextDocument(uri);
                    const editor = await vscode.window.showTextDocument(doc);
                    const pos = new vscode.Position(selected.symbol.line - 1, selected.symbol.column - 1);
                    editor.selection = new vscode.Selection(pos, pos);
                    editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
                }
            } else {
                vscode.window.showInformationMessage(`No symbols found matching "${symbolName}"`);
            }
        }
    );

    // Magellan refs in command
    const magellanRefsIn = vscode.commands.registerCommand(
        'voyager.magellan.refsIn',
        async () => {
            const editor = vscode.window.activeTextEditor;
            const defaultName = editor?.document.getText(editor.document.getWordRangeAtPosition(editor.selection.active)) || '';

            const symbolName = await vscode.window.showInputBox({
                placeHolder: 'symbol_name',
                prompt: 'Enter symbol name',
                value: defaultName
            });
            if (!symbolName) return;

            const filePath = await vscode.window.showInputBox({
                placeHolder: 'src/module.rs',
                prompt: 'Enter file path for disambiguation',
                value: editor?.document.uri.fsPath || ''
            });
            if (!filePath) return;

            const result = magellan.refs(symbolName, filePath, 'in');
            if (!result.success) {
                vscode.window.showErrorMessage(`Refs failed: ${result.error?.message}`);
                return;
            }

            if (result.data && result.data.length > 0) {
                const items = result.data.map(r => ({
                    label: `From: ${r.from_symbol}`,
                    description: `${r.from_path}:${r.line}`,
                    detail: `${r.from_path} -> ${r.to_symbol}`,
                    ref: r
                }));

                const selected = await vscode.window.showQuickPick(items, {
                    placeHolder: `Found ${result.data.length} incoming references`,
                    title: 'Incoming References'
                });

                if (selected) {
                    const uri = vscode.Uri.file(selected.ref.from_path);
                    const doc = await vscode.workspace.openTextDocument(uri);
                    const editor = await vscode.window.showTextDocument(doc);
                    const pos = new vscode.Position(selected.ref.line - 1, selected.ref.column - 1);
                    editor.selection = new vscode.Selection(pos, pos);
                    editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
                }
            } else {
                vscode.window.showInformationMessage(`No incoming references found for "${symbolName}"`);
            }
        }
    );

    // Magellan refs out command
    const magellanRefsOut = vscode.commands.registerCommand(
        'voyager.magellan.refsOut',
        async () => {
            const editor = vscode.window.activeTextEditor;
            const defaultName = editor?.document.getText(editor.document.getWordRangeAtPosition(editor.selection.active)) || '';

            const symbolName = await vscode.window.showInputBox({
                placeHolder: 'symbol_name',
                prompt: 'Enter symbol name',
                value: defaultName
            });
            if (!symbolName) return;

            const filePath = await vscode.window.showInputBox({
                placeHolder: 'src/module.rs',
                prompt: 'Enter file path for disambiguation',
                value: editor?.document.uri.fsPath || ''
            });
            if (!filePath) return;

            const result = magellan.refs(symbolName, filePath, 'out');
            if (!result.success) {
                vscode.window.showErrorMessage(`Refs failed: ${result.error?.message}`);
                return;
            }

            if (result.data && result.data.length > 0) {
                const items = result.data.map(r => ({
                    label: `To: ${r.to_symbol}`,
                    description: `${r.to_path}:${r.line}`,
                    detail: `${r.from_symbol} -> ${r.to_path}`,
                    ref: r
                }));

                const selected = await vscode.window.showQuickPick(items, {
                    placeHolder: `Found ${result.data.length} outgoing references`,
                    title: 'Outgoing References'
                });

                if (selected) {
                    const uri = vscode.Uri.file(selected.ref.to_path);
                    const doc = await vscode.workspace.openTextDocument(uri);
                    const editor = await vscode.window.showTextDocument(doc);
                    const pos = new vscode.Position(selected.ref.line - 1, selected.ref.column - 1);
                    editor.selection = new vscode.Selection(pos, pos);
                    editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
                }
            } else {
                vscode.window.showInformationMessage(`No outgoing references found for "${symbolName}"`);
            }
        }
    );

    // Magellan list symbols in file command
    const magellanListSymbols = vscode.commands.registerCommand(
        'voyager.magellan.listSymbols',
        async () => {
            const editor = vscode.window.activeTextEditor;
            const defaultPath = editor?.document.uri.fsPath || '';

            const filePath = await vscode.window.showInputBox({
                placeHolder: 'src/module.rs',
                prompt: 'Enter file path to list symbols',
                value: defaultPath
            });
            if (!filePath) return;

            // Use find with wildcard to get all symbols in file
            const result = magellan.find('', { path: filePath });
            if (!result.success) {
                vscode.window.showErrorMessage(`List symbols failed: ${result.error?.message}`);
                return;
            }

            if (result.data && result.data.length > 0) {
                const items = result.data.map(s => ({
                    label: s.name,
                    description: `${s.kind}:${s.line}`,
                    detail: `${s.path}:${s.line}:${s.column}`,
                    symbol: s
                }));

                await vscode.window.showQuickPick(items, {
                    placeHolder: `Found ${result.data.length} symbols`,
                    title: `Symbols in ${filePath}`
                });
            } else {
                vscode.window.showInformationMessage(`No symbols found in "${filePath}"`);
            }
        }
    );

    // Magellan cycles command
    const magellanCycles = vscode.commands.registerCommand(
        'voyager.magellan.cycles',
        async () => {
            vscode.window.showInformationMessage('Detecting cycles in call graph...', 'Check Output').then(selection => {
                if (selection === 'Check Output') {
                    vscode.commands.executeCommand('voyager.output.show');
                }
            });
            // Note: This would require adding a cycles() method to MagellanRunner
            // For now, show a message directing to CLI
            vscode.window.showWarningMessage('Use CLI: magellan cycles --db .codemcp/codegraph.db');
        }
    );

    // Magellan reachable command
    const magellanReachable = vscode.commands.registerCommand(
        'voyager.magellan.reachable',
        async () => {
            const symbolName = await vscode.window.showInputBox({
                placeHolder: 'symbol_name or ID',
                prompt: 'Enter symbol name/ID to find reachable symbols'
            });
            if (!symbolName) return;

            vscode.window.showInformationMessage(`Finding symbols reachable from "${symbolName}"...`);
            vscode.window.showWarningMessage('Use CLI: magellan reachable --db .codemcp/codegraph.db --symbol <ID>');
        }
    );

    // Magellan dead code command
    const magellanDeadCode = vscode.commands.registerCommand(
        'voyager.magellan.deadCode',
        async () => {
            const entryPoint = await vscode.window.showInputBox({
                placeHolder: 'main or entry_symbol_id',
                prompt: 'Enter entry point symbol'
            });
            if (!entryPoint) return;

            vscode.window.showInformationMessage(`Finding dead code from entry "${entryPoint}"...`);
            vscode.window.showWarningMessage('Use CLI: magellan dead-code --db .codemcp/codegraph.db --entry <ID>');
        }
    );

    // Mirage blast zone command
    const mirageBlastZone = vscode.commands.registerCommand(
        'voyager.mirage.blastZone',
        async () => {
            const functionName = await vscode.window.showInputBox({
                placeHolder: 'my_crate::function_name',
                prompt: 'Enter function name'
            });
            if (!functionName) return;

            const blockId = await vscode.window.showInputBox({
                placeHolder: '0',
                prompt: 'Enter block ID (default: 0)',
                value: '0'
            });
            if (!blockId) return;

            await cfgPanel.openCfg(functionName);
            vscode.window.showInformationMessage('Blast zone analysis - see CFG panel');
        }
    );

    // Mirage slice forward command
    const mirageSliceForward = vscode.commands.registerCommand(
        'voyager.mirage.sliceForward',
        async () => {
            const symbolName = await vscode.window.showInputBox({
                placeHolder: 'my_crate::function_name',
                prompt: 'Enter symbol to slice from'
            });
            if (!symbolName) return;

            vscode.window.showInformationMessage(`Forward slice from "${symbolName}"...`);
            vscode.window.showWarningMessage('Use CLI: mirage slice --db .codemcp/mirage.db --symbol <name> --direction forward');
        }
    );

    // Mirage slice backward command
    const mirageSliceBackward = vscode.commands.registerCommand(
        'voyager.mirage.sliceBackward',
        async () => {
            const symbolName = await vscode.window.showInputBox({
                placeHolder: 'my_crate::function_name',
                prompt: 'Enter symbol to slice from'
            });
            if (!symbolName) return;

            vscode.window.showInformationMessage(`Backward slice from "${symbolName}"...`);
            vscode.window.showWarningMessage('Use CLI: mirage slice --db .codemcp/mirage.db --symbol <name> --direction backward');
        }
    );

    // Mirage hotspots command
    const mirageHotspots = vscode.commands.registerCommand(
        'voyager.mirage.hotspots',
        async () => {
            const entryPoint = await vscode.window.showInputBox({
                placeHolder: 'main',
                prompt: 'Enter entry point function',
                value: 'main'
            });
            if (!entryPoint) return;

            vscode.window.showInformationMessage(`Finding hotspots from "${entryPoint}"...`);
            vscode.window.showWarningMessage('Use CLI: mirage hotspots --db .codemcp/mirage.db --entry <name> --top 10');
        }
    );

    // Splice patch command
    const splicePatch = vscode.commands.registerCommand(
        'voyager.splice.patch',
        async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('No file is active');
                return;
            }

            const document = editor.document;
            const position = editor.selection.active;
            const wordRange = document.getWordRangeAtPosition(position);

            const symbolName = wordRange
                ? document.getText(wordRange)
                : await vscode.window.showInputBox({
                    placeHolder: 'function_name',
                    prompt: 'Enter symbol name to patch'
                });

            if (!symbolName) return;

            const filePath = document.uri.fsPath;

            // Create a new untitled file for the patch content
            const patchDoc = await vscode.workspace.openTextDocument({
                language: 'rust',
                content: '// Enter new function body here\n// This will replace the existing body\n'
            });
            await vscode.window.showTextDocument(patchDoc);

            const confirm = await vscode.window.showInformationMessage(
                'Edit the patch content, then run "Apply Patch" when ready',
                'Apply Patch'
            );

            if (confirm === 'Apply Patch') {
                const newContent = patchDoc.getText();
                const splice = new SpliceRunner(dbPath);
                const result = splice.patch(filePath, symbolName, newContent);

                if (!result.success) {
                    vscode.window.showErrorMessage(`Patch failed: ${result.error?.message}`);
                    return;
                }

                vscode.window.showInformationMessage(
                    `Patched ${symbolName}: +${result.data?.lines_added || 0} -${result.data?.lines_removed || 0} lines`
                );
            }
        }
    );

    context.subscriptions.push(
        startMonitor,
        stopMonitor,
        openSearch,
        searchByKind,
        searchByPath,
        searchReferences,
        searchCalls,
        openCfg,
        cfgGraph,
        cfgPaths,
        cfgDominators,
        cfgLoops,
        magellanFind,
        magellanRefsIn,
        magellanRefsOut,
        magellanListSymbols,
        magellanCycles,
        magellanReachable,
        magellanDeadCode,
        mirageBlastZone,
        mirageSliceForward,
        mirageSliceBackward,
        mirageHotspots,
        splicePatch,
        renameSymbol,
        quickRename,
        checkBinariesCommand
    );
}

/**
 * Register tree views for the sidebar
 */
function registerTreeViews(context: vscode.ExtensionContext, monitorPanel: MonitorPanel, searchPanel: SearchPanel): void {
    // Monitor tree view
    const monitorProvider = new MonitorProvider(monitorPanel);
    const monitorView = vscode.window.createTreeView('voyager.monitor', {
        treeDataProvider: monitorProvider,
        showCollapseAll: true
    });

    // Search results tree view
    const searchProvider = new SearchResultsProvider(searchPanel);
    const searchView = vscode.window.createTreeView('voyager.searchResults', {
        treeDataProvider: searchProvider,
        showCollapseAll: true
    });

    // Handle search result selection
    searchView.onDidChangeSelection(async (e) => {
        if (e.selection.length > 0) {
            const item = e.selection[0] as SearchResultTreeItem;
            await searchPanel.navigateToResult(item.data);
        }
    });

    context.subscriptions.push(monitorView, searchView);
}

/**
 * Monitor Tree Data Provider
 * Shows Magellan watcher status and database statistics
 */
class MonitorProvider implements vscode.TreeDataProvider<MonitorItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<MonitorItem | undefined>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;
    private monitorPanel: MonitorPanel;

    constructor(monitorPanel: MonitorPanel) {
        this.monitorPanel = monitorPanel;
        // Subscribe to monitor panel changes
        this.monitorPanel.onDidChangeEmitter(() => this.refresh());
    }

    refresh(): void {
        this._onDidChangeTreeData.fire(undefined);
    }

    getTreeItem(element: MonitorItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: MonitorItem): Promise<MonitorItem[]> {
        if (!element) {
            // Root level - show platform and tools
            const data = await this.monitorPanel.getData();
            return [
                new MonitorItem(`Platform: ${data.platform}`, vscode.TreeItemCollapsibleState.None),
                new MonitorItem('Database', vscode.TreeItemCollapsibleState.Collapsed),
                new MonitorItem(`Watcher: ${this.getStateIcon(data.watcherState)} ${data.watcherState}`, vscode.TreeItemCollapsibleState.Collapsed),
                new MonitorItem('Binaries', vscode.TreeItemCollapsibleState.Collapsed)
            ];
        }

        if (element.label.startsWith('Database')) {
            // Fetch actual database status from MonitorPanel
            const data = await this.monitorPanel.getData();
            if (data.database) {
                const db = data.database;
                return [
                    new MonitorItem(`Files: ${db.files}`, vscode.TreeItemCollapsibleState.None),
                    new MonitorItem(`Symbols: ${db.symbols}`, vscode.TreeItemCollapsibleState.None),
                    new MonitorItem(`References: ${db.references}`, vscode.TreeItemCollapsibleState.None),
                    new MonitorItem(`Calls: ${db.calls}`, vscode.TreeItemCollapsibleState.None),
                    new MonitorItem(`Schema: v${db.schema}`, vscode.TreeItemCollapsibleState.None),
                ];
            } else {
                return [
                    new MonitorItem('$(error) Database not found', vscode.TreeItemCollapsibleState.None),
                    new MonitorItem('Run: magellan watch --root ./src --db .codemcp/codegraph.db', vscode.TreeItemCollapsibleState.None)
                ];
            }
        }

        if (element.label.startsWith('Watcher')) {
            // Fetch watcher status from MonitorPanel
            const data = await this.monitorPanel.getData();
            if (data.watcher) {
                return [
                    new MonitorItem(`PID: ${data.watcher.pid || 'N/A'}`, vscode.TreeItemCollapsibleState.None),
                    new MonitorItem(`Uptime: ${data.watcher.uptime || 'N/A'}`, vscode.TreeItemCollapsibleState.None)
                ];
            } else {
                return [
                    new MonitorItem('Watcher is stopped', vscode.TreeItemCollapsibleState.None)
                ];
            }
        }

        if (element.label.startsWith('Binaries')) {
            // Show binary status
            const info = await getBinaryInfo();
            return info.map(bin => {
                const status = bin.exists ? '$(pass) ' : '$(error) ';
                const version = bin.version ? ` (${bin.version})` : ' (not found)';
                return new MonitorItem(status + bin.tool + version, vscode.TreeItemCollapsibleState.None);
            });
        }

        return [];
    }
}

class MonitorItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState
    ) {
        super(label, collapsibleState);
    }
}

/**
 * Get icon for watcher state
 */
function getStateIcon(state: WatcherState): string {
    switch (state) {
        case WatcherState.Running:
            return '$(running)';
        case WatcherState.Starting:
            return '$(sync~spin)';
        case WatcherState.Stopping:
            return '$(loading)';
        case WatcherState.Stopped:
            return '$(circle-outline)';
        case WatcherState.Error:
            return '$(error)';
        default:
            return '';
    }
}

/**
 * Search Results Tree Data Provider
 * Shows llmgrep search results
 */
class SearchResultsProvider implements vscode.TreeDataProvider<SearchResultTreeItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<SearchResultTreeItem | undefined>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;
    private searchPanel: SearchPanel;

    constructor(searchPanel: SearchPanel) {
        this.searchPanel = searchPanel;
        // Subscribe to search panel changes
        this.searchPanel.onDidChangeEmitter(() => this.refresh());
    }

    refresh(): void {
        this._onDidChangeTreeData.fire(undefined);
    }

    getTreeItem(element: SearchResultTreeItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: SearchResultTreeItem): Promise<SearchResultTreeItem[]> {
        if (!element) {
            // Root level - show query summary or prompt
            const results = this.searchPanel.getResultsGroupedByFile();

            if (results.length === 0) {
                const querySummary = this.searchPanel.getQuerySummary();
                return [
                    new SearchResultTreeItem(
                        querySummary,
                        vscode.TreeItemCollapsibleState.None,
                        null
                    )
                ];
            }

            return results.map(r => this.createTreeItem(r));
        }

        // Return children of a file node
        if (element.data.children) {
            return element.data.children.map(r => this.createTreeItem(r));
        }

        return [];
    }

    private createTreeItem(item: import('./search').SearchResultItem): SearchResultTreeItem {
        const collapsibleState = item.children
            ? vscode.TreeItemCollapsibleState.Collapsed
            : vscode.TreeItemCollapsibleState.None;

        const treeItem = new SearchResultTreeItem(
            item.label,
            collapsibleState,
            item
        );

        // Add description and icon
        treeItem.description = item.description;
        treeItem.tooltip = `${item.filePath}:${item.line}:${item.column}`;

        // Add context value for click handling
        if (!item.children) {
            treeItem.command = {
                command: 'voyager.search.openResult',
                title: 'Open Result',
                arguments: [item]
            };
        }

        return treeItem;
    }
}

class SearchResultTreeItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState,
        public readonly data: import('./search').SearchResultItem | null
    ) {
        super(label, collapsibleState);
    }
}
