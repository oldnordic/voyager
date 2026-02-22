/**
 * Search Panel - Semantic code search with tree view
 */

import * as vscode from 'vscode';
import { CliRunner, LlmGrepRunner } from './cliRunner';
import { SupportedLanguage, getLanguageDisplayName } from './language';

interface SearchMatch {
  name: string;
  kind: string;
  path: string;
  line: number;
  column: number;
  score: number;
  symbol_id?: string;
}

export class SearchProvider implements vscode.TreeDataProvider<SearchItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<SearchItem | undefined | void> = new vscode.EventEmitter<SearchItem | undefined | void>();
  readonly onDidChangeTreeData: vscode.Event<SearchItem | undefined | void> = this._onDidChangeTreeData.event;

  private searchResults: SearchMatch[] = [];
  private lastQuery: string = '';
  private llmgrep: LlmGrepRunner;

  constructor(private dbPath: string) {
    this.llmgrep = new LlmGrepRunner(dbPath);
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: SearchItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: SearchItem): Promise<SearchItem[]> {
    if (element) {
      return Promise.resolve([]);
    }

    if (this.searchResults.length === 0) {
      return Promise.resolve([
        new SearchItem(
          'No results',
          this.lastQuery ? `Search for "${this.lastQuery}" to see results` : 'Use "Voyager: Search Code Graph" command',
          vscode.TreeItemCollapsibleState.None
        )
      ]);
    }

    // Group by file
    const byFile = new Map<string, SearchMatch[]>();
    for (const match of this.searchResults) {
      if (!byFile.has(match.path)) {
        byFile.set(match.path, []);
      }
      byFile.get(match.path)!.push(match);
    }

    const items: SearchItem[] = [];
    
    for (const [filePath, matches] of byFile) {
      const fileName = filePath.split('/').pop() || filePath;
      const dir = filePath.substring(0, filePath.length - fileName.length);
      
      const fileItem = new SearchItem(
        fileName,
        dir,
        vscode.TreeItemCollapsibleState.Expanded,
        undefined,
        '$(file-code)'
      );
      
      fileItem.children = matches.map(match => new SearchItem(
        match.name,
        `${match.kind} • Line ${match.line + 1}`,
        vscode.TreeItemCollapsibleState.None,
        {
          command: 'vscode.open',
          title: 'Open',
          arguments: [
            vscode.Uri.file(match.path),
            {
              selection: new vscode.Range(
                match.line,
                match.column,
                match.line,
                match.column
              )
            }
          ]
        },
        this.getIconForKind(match.kind),
        match
      ));
      
      items.push(fileItem);
    }

    return Promise.resolve(items);
  }

  private getIconForKind(kind: string): string {
    const kindLower = kind.toLowerCase();
    if (kindLower.includes('function') || kindLower.includes('method')) {
      return '$(symbol-method)';
    }
    if (kindLower.includes('struct') || kindLower.includes('class')) {
      return '$(symbol-class)';
    }
    if (kindLower.includes('trait') || kindLower.includes('interface')) {
      return '$(symbol-interface)';
    }
    if (kindLower.includes('enum')) {
      return '$(symbol-enum)';
    }
    if (kindLower.includes('module') || kindLower.includes('package')) {
      return '$(symbol-namespace)';
    }
    return '$(symbol-field)';
  }

  async search(query: string, language?: SupportedLanguage): Promise<void> {
    this.lastQuery = query;
    
    try {
      const result = this.llmgrep.search(query, {
        mode: 'symbols'
      });

      if (result.success && result.data) {
        const data = result.data as any;
        this.searchResults = (data.results || []).map((r: any) => ({
          name: r.name,
          kind: r.kind,
          path: r.span?.file_path || r.file_path || '',
          line: (r.span?.start_line || r.line || 0) - 1, // Convert to 0-indexed
          column: r.span?.start_col || r.column || 0,
          score: r.score || 0,
          symbol_id: r.symbol_id
        }));
      } else {
        this.searchResults = [];
      }
    } catch (error) {
      vscode.window.showErrorMessage(`Search failed: ${error}`);
      this.searchResults = [];
    }

    this.refresh();
  }

  clear(): void {
    this.searchResults = [];
    this.lastQuery = '';
    this.refresh();
  }
}

export class SearchItem extends vscode.TreeItem {
  children?: SearchItem[];
  match?: SearchMatch;

  constructor(
    public readonly label: string,
    public readonly description: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly command?: vscode.Command,
    public readonly icon?: string,
    match?: SearchMatch
  ) {
    super(label, collapsibleState);
    this.description = description;
    this.match = match;
    
    if (icon) {
      this.iconPath = new vscode.ThemeIcon(icon.replace('$(', '').replace(')', ''));
    }
    
    if (match) {
      this.tooltip = `${match.name}\n${match.kind}\n${match.path}:${match.line + 1}`;
    }
  }
}

/**
 * Show search input box
 */
export async function showSearchInput(searchProvider: SearchProvider): Promise<void> {
  const query = await vscode.window.showInputBox({
    prompt: 'Search for symbols',
    placeHolder: 'e.g., process_request, main, Config'
  });

  if (query) {
    await searchProvider.search(query);
    
    // Focus the search results view
    vscode.commands.executeCommand('voyager.searchResults.focus');
  }
}
