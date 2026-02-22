import * as vscode from 'vscode';
import { MirageRunner, CfgData, PathData, DominatorData, LoopData } from './cliRunner';
import { getBinaryPath } from './platform';
import { existsSync } from 'fs';

/**
 * CFG View Mode
 */
export enum CfgViewMode {
    Graph = 'graph',
    Paths = 'paths',
    Dominators = 'dominators',
    Loops = 'loops'
}

/**
 * CFG Panel - Manages CFG visualization via Mirage
 */
export class CfgPanel {
    private runner: MirageRunner;
    private currentFunction?: string;
    private currentMode: CfgViewMode = CfgViewMode.Graph;
    private currentData?: CfgData | PathData | DominatorData | LoopData;
    private panel?: vscode.WebviewPanel;
    private outputChannel: vscode.OutputChannel;

    constructor() {
        const config = vscode.workspace.getConfiguration('voyager');
        const dbPath = config.get<string>('database.path') || '.codemcp/codegraph.db';
        this.runner = new MirageRunner(dbPath);
        this.outputChannel = vscode.window.createOutputChannel('Voyager CFG');
    }

    /**
     * Open CFG viewer for a function
     */
    async openCfg(functionName?: string): Promise<void> {
        if (!this.checkBinary()) {
            return;
        }

        // Get function name if not provided
        if (!functionName) {
            functionName = await this.promptForFunction();
            if (!functionName) {
                return; // User cancelled
            }
        }

        this.currentFunction = functionName;

        // Ask for view mode
        const mode = await this.promptForMode();
        if (!mode) {
            return;
        }

        this.currentMode = mode;

        // Fetch and display CFG data
        await this.fetchAndDisplay();
    }

    /**
     * Switch view mode for current function
     */
    async switchMode(mode: CfgViewMode): Promise<void> {
        if (!this.currentFunction) {
            vscode.window.showWarningMessage('No function loaded. Use "Show CFG" command first.');
            return;
        }

        this.currentMode = mode;
        await this.fetchAndDisplay();
    }

    /**
     * Prompt user for function name
     */
    private async promptForFunction(): Promise<string | undefined> {
        // Try to get function from current cursor position
        const editor = vscode.window.activeTextEditor;
        let defaultName = '';

        if (editor) {
            const document = editor.document;
            const position = editor.selection.active;
            const line = document.lineAt(position).text;

            // Simple heuristic: find function-like name on current line
            const fnMatch = line.match(/(fn\s+|func\s+|function\s+)?([A-Za-z_][A-Za-z0-9_]*)/);
            if (fnMatch) {
                defaultName = fnMatch[2];
            }
        }

        return await vscode.window.showInputBox({
            placeHolder: 'my_crate::function_name',
            prompt: 'Enter fully qualified function name (e.g., my_crate::module::function)',
            value: defaultName
        });
    }

    /**
     * Prompt user for view mode
     */
    private async promptForMode(): Promise<CfgViewMode | undefined> {
        const options = [
            { label: 'Control Flow Graph', value: CfgViewMode.Graph, description: 'Visualize CFG blocks and edges' },
            { label: 'Execution Paths', value: CfgViewMode.Paths, description: 'List all execution paths' },
            { label: 'Dominator Tree', value: CfgViewMode.Dominators, description: 'Show dominator relationships' },
            { label: 'Loops', value: CfgViewMode.Loops, description: 'Show natural loops' }
        ];

        const selected = await vscode.window.showQuickPick(options, {
            placeHolder: 'Select view mode',
            title: 'CFG View Mode'
        });

        return selected?.value as CfgViewMode;
    }

    /**
     * Fetch CFG data and display in webview
     */
    private async fetchAndDisplay(): Promise<void> {
        let result: any;

        switch (this.currentMode) {
            case CfgViewMode.Graph:
                result = this.runner.cfg(this.currentFunction);
                break;
            case CfgViewMode.Paths:
                result = this.runner.paths(this.currentFunction);
                break;
            case CfgViewMode.Dominators:
                result = this.runner.dominators(this.currentFunction);
                break;
            case CfgViewMode.Loops:
                result = this.runner.loops(this.currentFunction);
                break;
        }

        if (!result.success) {
            this.outputChannel.appendLine(`CFG fetch failed: ${result.error?.message || 'Unknown error'}`);
            this.outputChannel.show(true);
            vscode.window.showErrorMessage(`Failed to load CFG: ${result.error?.message || 'Unknown error'}`);
            this.currentData = undefined;
            return;
        }

        this.currentData = result.data;
        await this.showWebview();
    }

    /**
     * Create or update webview panel
     */
    private async showWebview(): Promise<void> {
        if (!this.panel) {
            this.panel = vscode.window.createWebviewPanel(
                'voyager.cfg',
                `CFG: ${this.currentFunction}`,
                vscode.ViewColumn.Two,
                {
                    enableScripts: true,
                    retainContextWhenHidden: true
                }
            );

            this.panel.onDidDispose(() => {
                this.panel = undefined;
            });
        }

        this.panel.title = `CFG: ${this.currentFunction} (${this.currentMode})`;
        this.panel.webview.html = this.getWebviewContent();
    }

    /**
     * Generate webview HTML content
     */
    private getWebviewContent(): string {
        if (!this.currentData) {
            return this.getHtml('No data available');
        }

        switch (this.currentMode) {
            case CfgViewMode.Graph:
                return this.getGraphView(this.currentData as CfgData);
            case CfgViewMode.Paths:
                return this.getPathsView(this.currentData as PathData);
            case CfgViewMode.Dominators:
                return this.getDominatorsView(this.currentData as DominatorData);
            case CfgViewMode.Loops:
                return this.getLoopsView(this.currentData as LoopData);
        }
    }

    /**
     * Generate CFG graph visualization HTML
     */
    private getGraphView(data: CfgData): string {
        const blocks = data.blocks.map(b => {
            const entry = b.is_entry ? ' [ENTRY]' : '';
            const exit = b.is_exit ? ' [EXIT]' : '';
            return `Block ${b.id}${entry}${exit}: lines ${b.line_start}-${b.line_end}`;
        }).join('\n');

        const edges = data.edges.map(e => {
            return `${e.from} -> ${e.to} (${e.kind})`;
        }).join('\n');

        return this.getHtml(`
            <h2>Control Flow Graph</h2>
            <h3>${data.function}</h3>

            <div class="section">
                <h3>Blocks (${data.blocks.length})</h3>
                <pre>${this.escapeHtml(blocks)}</pre>
            </div>

            <div class="section">
                <h3>Edges (${data.edges.length})</h3>
                <pre>${this.escapeHtml(edges)}</pre>
            </div>

            <div class="section">
                <h3>Graph Visualization</h3>
                <svg id="cfg-svg" width="100%" height="400"></svg>
            </div>

            <script>
                (function() {
                    const svg = document.getElementById('cfg-svg');
                    const blocks = ${JSON.stringify(data.blocks)};
                    const edges = ${JSON.stringify(data.edges)};

                    // Simple hierarchical layout
                    const levels = new Map();
                    blocks.forEach(b => {
                        if (!levels.has(b.line_start)) {
                            levels.set(b.line_start, []);
                        }
                        levels.get(b.line_start).push(b);
                    });

                    const sortedLevels = Array.from(levels.keys()).sort((a, b) => a - b);
                    const blockY = new Map();
                    sortedLevels.forEach((line, i) => {
                        levels.get(line).forEach(b => {
                            blockY.set(b.id, i * 80 + 40);
                        });
                    });

                    const blockX = new Map();
                    const xPerLevel = 800 / Math.max(blocks.length, 1);
                    blocks.forEach((b, i) => {
                        blockX.set(b.id, i * xPerLevel + 50);
                    });

                    // Draw edges
                    edges.forEach(e => {
                        const x1 = blockX.get(e.from) || 0;
                        const y1 = blockY.get(e.from) || 0;
                        const x2 = blockX.get(e.to) || 0;
                        const y2 = blockY.get(e.to) || 0;

                        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                        line.setAttribute('x1', x1 + 40);
                        line.setAttribute('y1', y1);
                        line.setAttribute('x2', x2 + 40);
                        line.setAttribute('y2', y2);
                        line.setAttribute('stroke', e.kind === 'true' ? '#4CAF50' : e.kind === 'false' ? '#f44336' : '#2196F3');
                        line.setAttribute('stroke-width', '2');
                        line.setAttribute('marker-end', 'url(#arrow)');
                        svg.appendChild(line);
                    });

                    // Draw arrow marker
                    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
                    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
                    marker.setAttribute('id', 'arrow');
                    marker.setAttribute('viewBox', '0 0 10 10');
                    marker.setAttribute('refX', '10');
                    marker.setAttribute('refY', '5');
                    marker.setAttribute('markerWidth', '6');
                    marker.setAttribute('markerHeight', '6');
                    marker.setAttribute('orient', 'auto');

                    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                    path.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
                    path.setAttribute('fill', '#666');
                    marker.appendChild(path);
                    defs.appendChild(marker);
                    svg.appendChild(defs);

                    // Draw blocks
                    blocks.forEach(b => {
                        const x = blockX.get(b.id) || 0;
                        const y = blockY.get(b.id) || 0;

                        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');

                        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                        rect.setAttribute('x', x);
                        rect.setAttribute('y', y - 20);
                        rect.setAttribute('width', '80');
                        rect.setAttribute('height', '40');
                        rect.setAttribute('fill', b.is_entry ? '#4CAF50' : b.is_exit ? '#f44336' : '#2196F3');
                        rect.setAttribute('rx', '5');
                        g.appendChild(rect);

                        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                        text.setAttribute('x', x + 40);
                        text.setAttribute('y', y + 5);
                        text.setAttribute('text-anchor', 'middle');
                        text.setAttribute('fill', 'white');
                        text.setAttribute('font-size', '12');
                        text.textContent = 'B' + b.id;
                        g.appendChild(text);

                        svg.appendChild(g);
                    });
                })();
            </script>
        `);
    }

    /**
     * Generate execution paths HTML
     */
    private getPathsView(data: PathData): string {
        const paths = data.paths.map((p, i) => {
            const blocks = p.blocks.map(b => `B${b}`).join(' → ');
            return `<li>Path ${i + 1} (${p.length} blocks): ${blocks}</li>`;
        }).join('\n');

        return this.getHtml(`
            <h2>Execution Paths</h2>
            <h3>${data.function}</h3>
            <p>Total paths: ${data.paths.length}</p>
            <ul>${paths}</ul>
        `);
    }

    /**
     * Generate dominators HTML
     */
    private getDominatorsView(data: DominatorData): string {
        const doms = data.dominators.map((domSet, i) => {
            const doms = domSet.map(d => `B${d}`).join(', ');
            return `<li>B${i}: { ${doms} }</li>`;
        }).join('\n');

        return this.getHtml(`
            <h2>Dominator Tree</h2>
            <h3>${data.function}</h3>
            <ul>${doms}</ul>
        `);
    }

    /**
     * Generate loops HTML
     */
    private getLoopsView(data: LoopData): string {
        const loops = data.loops.map((l, i) => {
            const blocks = l.blocks.map(b => `B${b}`).join(', ');
            return `<li>Loop ${i + 1}: Header B${l.header}, Depth ${l.depth}, Blocks [${blocks}]</li>`;
        }).join('\n');

        return this.getHtml(`
            <h2>Natural Loops</h2>
            <h3>${data.function}</h3>
            <p>Total loops: ${data.loops.length}</p>
            <ul>${loops}</ul>
        `);
    }

    /**
     * Base HTML template
     */
    private getHtml(body: string): string {
        return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body {
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
            color: var(--vscode-foreground);
            background-color: var(--vscode-editor-background);
            padding: 20px;
        }
        h2 {
            color: var(--vscode-textLink-foreground);
            border-bottom: 1px solid var(--vscode-panel-border);
            padding-bottom: 10px;
        }
        h3 {
            color: var(--vscode-foreground);
            margin-top: 20px;
        }
        .section {
            margin: 20px 0;
        }
        pre {
            background-color: var(--vscode-textCodeBlock-background);
            padding: 10px;
            border-radius: 4px;
            overflow-x: auto;
        }
        code {
            font-family: var(--vscode-editor-font-family);
            font-size: var(--vscode-editor-font-size);
        }
        ul {
            list-style-type: none;
            padding-left: 0;
        }
        li {
            padding: 8px 0;
            border-bottom: 1px solid var(--vscode-panel-border);
        }
        li:hover {
            background-color: var(--vscode-list-hoverBackground);
        }
        svg {
            background-color: var(--vscode-editor-background);
            border: 1px solid var(--vscode-panel-border);
            border-radius: 4px;
        }
    </style>
</head>
<body>
    ${body}
</body>
</html>`;
    }

    /**
     * Escape HTML entities
     */
    private escapeHtml(text: string): string {
        const map: Record<string, string> = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return text.replace(/[&<>"']/g, m => map[m]);
    }

    /**
     * Check if mirage binary exists
     */
    private checkBinary(): boolean {
        const miragePath = getBinaryPath('mirage');
        if (!existsSync(miragePath)) {
            vscode.window.showErrorMessage(
                `mirage binary not found at: ${miragePath}`,
                'Check Binaries'
            );
            return false;
        }
        return true;
    }

    /**
     * Dispose resources
     */
    dispose(): void {
        this.panel?.dispose();
        this.outputChannel.dispose();
    }
}
