/**
 * CFG Viewer - Webview panel for control flow graph visualization
 */

import * as vscode from 'vscode';
import { MirageRunner } from './cliRunner';

export class CfgPanel {
  public static currentPanel: CfgPanel | undefined;
  private readonly _panel: vscode.WebviewPanel;
  private _disposables: vscode.Disposable[] = [];
  private mirage: MirageRunner;

  public static createOrShow(extensionUri: vscode.Uri, dbPath: string, functionName?: string) {
    const column = vscode.window.activeTextEditor
      ? vscode.window.activeTextEditor.viewColumn
      : undefined;

    // If we already have a panel, show it
    if (CfgPanel.currentPanel) {
      CfgPanel.currentPanel._panel.reveal(column);
      if (functionName) {
        CfgPanel.currentPanel.loadCfg(functionName);
      }
      return;
    }

    // Otherwise, create a new panel
    const panel = vscode.window.createWebviewPanel(
      'voyagerCfg',
      'Voyager CFG',
      column || vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [extensionUri]
      }
    );

    CfgPanel.currentPanel = new CfgPanel(panel, extensionUri, dbPath, functionName);
  }

  private constructor(
    panel: vscode.WebviewPanel,
    private readonly _extensionUri: vscode.Uri,
    dbPath: string,
    functionName?: string
  ) {
    this._panel = panel;
    this.mirage = new MirageRunner(dbPath);

    // Set initial content
    this._update();

    // Load CFG if function name provided
    if (functionName) {
      this.loadCfg(functionName);
    }

    // Listen for when the panel is disposed
    this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

    // Handle messages from the webview
    this._panel.webview.onDidReceiveMessage(
      message => {
        switch (message.command) {
          case 'loadFunction':
            this.loadCfg(message.functionName);
            return;
          case 'showPaths':
            this.showExecutionPaths(message.functionName);
            return;
        }
      },
      null,
      this._disposables
    );
  }

  public async loadCfg(functionName: string): Promise<void> {
    try {
      this._panel.title = `CFG: ${functionName}`;
      
      const result = this.mirage.cfg(functionName);
      
      if (!result.success || !result.data) {
        this._panel.webview.postMessage({
          command: 'showError',
          text: result.error?.message || 'Failed to load CFG'
        });
        return;
      }

      const data = result.data as any;
      const dot = this.convertToDot(data, functionName);

      this._panel.webview.postMessage({
        command: 'showGraph',
        dot: dot,
        functionName: functionName
      });
    } catch (error) {
      this._panel.webview.postMessage({
        command: 'showError',
        text: `Error: ${error}`
      });
    }
  }

  private async showExecutionPaths(functionName: string): Promise<void> {
    try {
      const result = this.mirage.paths(functionName);
      
      if (!result.success || !result.data) {
        vscode.window.showErrorMessage('Failed to load execution paths');
        return;
      }

      const data = result.data as any;
      const paths = data.paths || [];
      
      vscode.window.showInformationMessage(
        `Found ${paths.length} execution path(s) through ${functionName}`
      );
    } catch (error) {
      vscode.window.showErrorMessage(`Error: ${error}`);
    }
  }

  private convertToDot(data: any, functionName: string): string {
    // Convert mirage CFG data to DOT format
    let dot = `digraph CFG {\n`;
    dot += `  rankdir=TB;\n`;
    dot += `  node [shape=box, style=rounded, fontname="Helvetica"];\n`;
    dot += `  label="${functionName}";\n`;
    dot += `  labelloc=t;\n\n`;

    // Add nodes
    const blocks = data.blocks || [];
    for (const block of blocks) {
      const label = block.label || `Block ${block.id}`;
      const color = block.is_entry ? 'lightgreen' : (block.is_exit ? 'lightcoral' : 'lightblue');
      dot += `  "${block.id}" [label="${label}", fillcolor=${color}, style=filled];\n`;
    }

    dot += '\n';

    // Add edges
    const edges = data.edges || [];
    for (const edge of edges) {
      const style = edge.kind === 'conditional' ? 'dashed' : 'solid';
      dot += `  "${edge.from}" -> "${edge.to}" [style=${style}];\n`;
    }

    dot += '}';
    return dot;
  }

  private _update() {
    const webview = this._panel.webview;
    webview.html = this._getHtmlForWebview(webview);
  }

  private _getHtmlForWebview(webview: vscode.Webview): string {
    // Use d3-graphviz for rendering
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Voyager CFG</title>
    <script src="https://d3js.org/d3.v7.min.js"></script>
    <script src="https://unpkg.com/d3-graphviz@5.0.2/build/d3-graphviz.js"></script>
    <style>
        body {
            font-family: var(--vscode-font-family);
            background-color: var(--vscode-editor-background);
            color: var(--vscode-editor-foreground);
            margin: 0;
            padding: 10px;
        }
        #controls {
            margin-bottom: 10px;
            padding: 10px;
            background: var(--vscode-panel-background);
            border: 1px solid var(--vscode-panel-border);
        }
        #controls input {
            padding: 5px 10px;
            background: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border: 1px solid var(--vscode-input-border);
            margin-right: 10px;
        }
        #controls button {
            padding: 5px 15px;
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none;
            cursor: pointer;
            margin-right: 5px;
        }
        #controls button:hover {
            background: var(--vscode-button-hoverBackground);
        }
        #graph {
            width: 100%;
            height: calc(100vh - 100px);
            overflow: auto;
        }
        #error {
            color: var(--vscode-errorForeground);
            padding: 20px;
            display: none;
        }
        #loading {
            text-align: center;
            padding: 50px;
            display: none;
        }
    </style>
</head>
<body>
    <div id="controls">
        <input type="text" id="functionInput" placeholder="Enter function name..." />
        <button onclick="loadFunction()">Show CFG</button>
        <button onclick="showPaths()">Show Paths</button>
    </div>
    <div id="loading">Loading...</div>
    <div id="error"></div>
    <div id="graph"></div>

    <script>
        const vscode = acquireVsCodeApi();
        let currentFunction = '';

        function loadFunction() {
            const input = document.getElementById('functionInput');
            const functionName = input.value.trim();
            if (functionName) {
                currentFunction = functionName;
                showLoading(true);
                vscode.postMessage({
                    command: 'loadFunction',
                    functionName: functionName
                });
            }
        }

        function showPaths() {
            if (currentFunction) {
                vscode.postMessage({
                    command: 'showPaths',
                    functionName: currentFunction
                });
            } else {
                showError('Please load a function first');
            }
        }

        function showLoading(show) {
            document.getElementById('loading').style.display = show ? 'block' : 'none';
            document.getElementById('graph').style.display = show ? 'none' : 'block';
        }

        function showError(message) {
            const errorDiv = document.getElementById('error');
            errorDiv.textContent = message;
            errorDiv.style.display = 'block';
            document.getElementById('graph').style.display = 'none';
            showLoading(false);
        }

        function renderGraph(dot) {
            document.getElementById('error').style.display = 'none';
            document.getElementById('graph').style.display = 'block';
            showLoading(false);

            d3.select("#graph").graphviz()
                .renderDot(dot);
        }

        // Handle messages from extension
        window.addEventListener('message', event => {
            const message = event.data;
            
            switch (message.command) {
                case 'showGraph':
                    document.getElementById('functionInput').value = message.functionName;
                    currentFunction = message.functionName;
                    renderGraph(message.dot);
                    break;
                case 'showError':
                    showError(message.text);
                    break;
            }
        });

        // Load on Enter key
        document.getElementById('functionInput').addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                loadFunction();
            }
        });
    </script>
</body>
</html>`;
  }

  public dispose() {
    CfgPanel.currentPanel = undefined;

    this._panel.dispose();

    while (this._disposables.length) {
      const x = this._disposables.pop();
      if (x) {
        x.dispose();
      }
    }
  }
}
