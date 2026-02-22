/**
 * Voyager - Visual Code Graph Extension
 * Main extension entry point
 */

import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { MagellanRunner, LlmGrepRunner, MirageRunner, SpliceRunner } from './cliRunner';
import { SupportedLanguage, detectLanguage } from './language';
import { MonitorProvider } from './monitor';
import { SearchProvider, showSearchInput } from './search';
import { CfgPanel } from './cfg';

let outputChannel: vscode.OutputChannel;

export function activate(context: vscode.ExtensionContext) {
  outputChannel = vscode.window.createOutputChannel('Voyager');
  outputChannel.appendLine('Voyager: Activating...');

  // Find project root and database
  const workspaceRoot = getWorkspaceRoot();
  const dbPath = findDatabase(workspaceRoot);

  if (!dbPath) {
    vscode.window.showWarningMessage(
      'Voyager: No codegraph.db found. Run "Voyager: Initialize Project" to index your code.'
    );
  }

  // Initialize providers
  const monitor = new MonitorProvider(dbPath || path.join(workspaceRoot, '.codemcp', 'codegraph.db'));
  const searchProvider = new SearchProvider(dbPath || path.join(workspaceRoot, '.codemcp', 'codegraph.db'));

  // Register tree data providers
  vscode.window.registerTreeDataProvider('voyager.monitor', monitor);
  vscode.window.registerTreeDataProvider('voyager.searchResults', searchProvider);

  // Register commands
  context.subscriptions.push(
    // Core commands
    vscode.commands.registerCommand('voyager.initialize', initializeProject),
    vscode.commands.registerCommand('voyager.refreshDatabase', refreshDatabase),
    vscode.commands.registerCommand('voyager.showOutput', () => outputChannel.show()),

    // Search commands
    vscode.commands.registerCommand('voyager.search', () => {
      if (!dbPath) {
        vscode.window.showErrorMessage('No database found. Initialize project first.');
        return;
      }
      showSearchInput(searchProvider);
    }),
    vscode.commands.registerCommand('voyager.clearSearch', () => searchProvider.clear()),

    // CFG commands
    vscode.commands.registerCommand('voyager.showCfg', (functionName?: string) => {
      if (!dbPath) {
        vscode.window.showErrorMessage('No database found. Initialize project first.');
        return;
      }
      if (!functionName) {
        functionName = getSymbolAtCursor();
      }
      if (functionName) {
        CfgPanel.createOrShow(context.extensionUri, dbPath, functionName);
      } else {
        CfgPanel.createOrShow(context.extensionUri, dbPath);
      }
    }),

    // Symbol commands
    vscode.commands.registerCommand('voyager.findReferences', findReferences),
    vscode.commands.registerCommand('voyager.showImpact', showImpactAnalysis),

    // Monitor commands
    vscode.commands.registerCommand('voyager.refreshMonitor', () => monitor.refresh()),

    // Auto-index on save
    vscode.workspace.onDidSaveTextDocument(async (doc) => {
      const lang = detectLanguage(doc.fileName);
      if (lang !== undefined) {
        await monitor.onFileChanged(doc.fileName);
      }
    })
  );

  outputChannel.appendLine(`Voyager: Activated (DB: ${dbPath || 'not found'})`);
}

export function deactivate() {
  outputChannel?.dispose();
}

// ─────────────────────────────────────────────────────────────────────────────
// Command implementations
// ─────────────────────────────────────────────────────────────────────────────

async function initializeProject(): Promise<void> {
  const workspaceRoot = getWorkspaceRoot();
  const dbDir = path.join(workspaceRoot, '.codemcp');

  // Ensure .codemcp directory exists
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const dbPath = path.join(dbDir, 'codegraph.db');

  outputChannel.appendLine(`Initializing project at ${workspaceRoot}...`);
  outputChannel.show();

  try {
    const magellan = new MagellanRunner(dbPath);
    
    // Show progress
    await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: 'Voyager: Indexing project...',
      cancellable: false
    }, async (progress) => {
      progress.report({ increment: 0 });
      
      const result = magellan.init(workspaceRoot, ['src', 'lib']);
      
      progress.report({ increment: 100 });
      
      if (result.success) {
        const data = result.data as any;
        const count = data?.symbol_count || 'unknown';
        vscode.window.showInformationMessage(
          `Voyager: Indexed ${count} symbols successfully`
        );
      } else {
        throw new Error(result.error?.message || 'Unknown error');
      }
    });
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to initialize: ${error}`);
    outputChannel.appendLine(`Error: ${error}`);
  }
}

async function refreshDatabase(): Promise<void> {
  const workspaceRoot = getWorkspaceRoot();
  const dbPath = findDatabase(workspaceRoot);

  if (!dbPath) {
    vscode.window.showErrorMessage('No database found. Initialize project first.');
    return;
  }

  outputChannel.appendLine('Refreshing database...');

  try {
    const magellan = new MagellanRunner(dbPath);
    const result = magellan.init(workspaceRoot, ['src', 'lib'], true);

    if (result.success) {
      vscode.window.showInformationMessage('Database refreshed');
    } else {
      throw new Error(result.error?.message || 'Unknown error');
    }
  } catch (error) {
    vscode.window.showErrorMessage(`Refresh failed: ${error}`);
  }
}

async function findReferences(): Promise<void> {
  const symbol = getSymbolAtCursor();
  if (!symbol) {
    vscode.window.showInformationMessage('No symbol found at cursor');
    return;
  }

  const workspaceRoot = getWorkspaceRoot();
  const dbPath = findDatabase(workspaceRoot);

  if (!dbPath) {
    vscode.window.showErrorMessage('No database found. Initialize project first.');
    return;
  }

  try {
    const llmgrep = new LlmGrepRunner(dbPath);
    const result = llmgrep.search(symbol, { mode: 'references' });

    if (result.success && result.data) {
      const data = result.data as any;
      const refs = data.results || [];
      
      // Show in output channel for now (could be a panel)
      outputChannel.appendLine(`\nReferences to ${symbol}:`);
      outputChannel.appendLine('='.repeat(40));
      
      for (const ref of refs.slice(0, 20)) {
        const file = ref.file_path || ref.path || 'unknown';
        const line = ref.line || 0;
        outputChannel.appendLine(`  ${file}:${line}`);
      }
      
      if (refs.length > 20) {
        outputChannel.appendLine(`  ... and ${refs.length - 20} more`);
      }
      
      outputChannel.show();
    } else {
      vscode.window.showInformationMessage(`No references found for ${symbol}`);
    }
  } catch (error) {
    vscode.window.showErrorMessage(`Find references failed: ${error}`);
  }
}

async function showImpactAnalysis(): Promise<void> {
  const symbol = getSymbolAtCursor();
  if (!symbol) {
    vscode.window.showInformationMessage('No symbol found at cursor');
    return;
  }

  const workspaceRoot = getWorkspaceRoot();
  const dbPath = findDatabase(workspaceRoot);

  if (!dbPath) {
    vscode.window.showErrorMessage('No database found. Initialize project first.');
    return;
  }

  try {
    const mirage = new MirageRunner(dbPath);
    const result = mirage.impact(symbol, 2);

    if (result.success && result.data) {
      const data = result.data as any;
      const affected = data.affected_symbols || [];
      
      outputChannel.appendLine(`\nImpact analysis for ${symbol}:`);
      outputChannel.appendLine('='.repeat(40));
      outputChannel.appendLine(`Impact level: ${data.impact_level || 'unknown'}`);
      outputChannel.appendLine(`Affected symbols: ${affected.length}`);
      
      for (const sym of affected.slice(0, 20)) {
        outputChannel.appendLine(`  - ${sym.name} (${sym.kind})`);
      }
      
      outputChannel.show();
    } else {
      vscode.window.showInformationMessage(`No impact data for ${symbol}`);
    }
  } catch (error) {
    vscode.window.showErrorMessage(`Impact analysis failed: ${error}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function getWorkspaceRoot(): string {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    throw new Error('No workspace folder open');
  }
  return folders[0].uri.fsPath;
}

function findDatabase(workspaceRoot: string): string | undefined {
  const candidates = [
    path.join(workspaceRoot, '.codemcp', 'codegraph.db'),
    path.join(workspaceRoot, 'codegraph.db'),
    path.join(workspaceRoot, '.forge', 'graph.db'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

function getSymbolAtCursor(): string | undefined {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    return undefined;
  }

  const position = editor.selection.active;
  const wordRange = editor.document.getWordRangeAtPosition(position);
  
  if (wordRange) {
    return editor.document.getText(wordRange);
  }

  return undefined;
}
