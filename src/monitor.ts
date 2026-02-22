/**
 * Monitor Panel - Shows database status and watcher controls
 */

import * as vscode from 'vscode';
import { CliRunner, MagellanRunner } from './cliRunner';

interface WatcherState {
  isRunning: boolean;
  childProcess?: any;
  startTime?: Date;
}

export class MonitorProvider implements vscode.TreeDataProvider<MonitorItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<MonitorItem | undefined | void> = new vscode.EventEmitter<MonitorItem | undefined | void>();
  readonly onDidChangeTreeData: vscode.Event<MonitorItem | undefined | void> = this._onDidChangeTreeData.event;

  private watcherState: WatcherState = { isRunning: false };
  private magellan: MagellanRunner;
  private refreshInterval?: NodeJS.Timeout;

  constructor(private dbPath: string) {
    this.magellan = new MagellanRunner(dbPath);
    this.startRefreshInterval();
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  private startRefreshInterval(): void {
    // Refresh every 5 seconds when watching
    this.refreshInterval = setInterval(() => {
      if (this.watcherState.isRunning) {
        this.refresh();
      }
    }, 5000);
  }

  dispose(): void {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
    }
    this.stopWatcher();
  }

  /**
   * Called when a file is changed/saved
   */
  async onFileChanged(filePath: string): Promise<void> {
    // For now just refresh the view
    // In the future, could trigger incremental re-indexing
    this.refresh();
  }

  getTreeItem(element: MonitorItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: MonitorItem): Promise<MonitorItem[]> {
    if (element) {
      return [];
    }

    const items: MonitorItem[] = [];

    // Watcher control
    if (this.watcherState.isRunning) {
      items.push(new MonitorItem(
        'Watcher',
        'Running',
        vscode.TreeItemCollapsibleState.None,
        {
          command: 'voyager.monitor.stop',
          title: 'Stop Watcher',
          arguments: []
        },
        '$(debug-stop)'
      ));
      
      if (this.watcherState.startTime) {
        const duration = Math.floor((Date.now() - this.watcherState.startTime.getTime()) / 1000);
        items.push(new MonitorItem(
          'Duration',
          `${Math.floor(duration / 60)}m ${duration % 60}s`,
          vscode.TreeItemCollapsibleState.None,
          undefined,
          '$(clock)'
        ));
      }
    } else {
      items.push(new MonitorItem(
        'Watcher',
        'Stopped',
        vscode.TreeItemCollapsibleState.None,
        {
          command: 'voyager.monitor.start',
          title: 'Start Watcher',
          arguments: []
        },
        '$(debug-start)'
      ));
    }

    items.push(new MonitorItem('', '', vscode.TreeItemCollapsibleState.None)); // Spacer

    // Database stats
    try {
      const status = this.magellan.status();
      if (status.success && status.data) {
        const data = status.data as any;
        
        items.push(new MonitorItem(
          'Database',
          this.dbPath,
          vscode.TreeItemCollapsibleState.None,
          undefined,
          '$(database)'
        ));

        items.push(new MonitorItem(
          'Files',
          `${data.files || 0}`,
          vscode.TreeItemCollapsibleState.None,
          undefined,
          '$(file)'
        ));

        items.push(new MonitorItem(
          'Symbols',
          `${data.symbols || 0}`,
          vscode.TreeItemCollapsibleState.None,
          undefined,
          '$(symbol-class)'
        ));

        items.push(new MonitorItem(
          'References',
          `${data.references || 0}`,
          vscode.TreeItemCollapsibleState.None,
          undefined,
          '$(references)'
        ));

        items.push(new MonitorItem(
          'Calls',
          `${data.calls || 0}`,
          vscode.TreeItemCollapsibleState.None,
          undefined,
          '$(call-incoming)'
        ));
      } else {
        items.push(new MonitorItem(
          'Database',
          'Not indexed',
          vscode.TreeItemCollapsibleState.None,
          {
            command: 'voyager.monitor.start',
            title: 'Start Indexing',
            arguments: []
          },
          '$(warning)'
        ));
      }
    } catch (error) {
      items.push(new MonitorItem(
        'Error',
        'Failed to load stats',
        vscode.TreeItemCollapsibleState.None,
        undefined,
        '$(error)'
      ));
    }

    return items;
  }

  async startWatcher(): Promise<void> {
    if (this.watcherState.isRunning) {
      vscode.window.showInformationMessage('Watcher is already running');
      return;
    }

    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
      vscode.window.showErrorMessage('No workspace folder open');
      return;
    }

    try {
      const runner = new CliRunner(this.dbPath);
      const child = runner.spawnBackground('magellan', ['watch', '--root', workspaceRoot]);
      
      this.watcherState = {
        isRunning: true,
        childProcess: child,
        startTime: new Date()
      };

      vscode.window.showInformationMessage('Magellan watcher started');
      this.refresh();
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to start watcher: ${error}`);
    }
  }

  async stopWatcher(): Promise<void> {
    if (!this.watcherState.isRunning) {
      return;
    }

    try {
      if (this.watcherState.childProcess) {
        this.watcherState.childProcess.kill();
      }
      
      this.watcherState = { isRunning: false };
      vscode.window.showInformationMessage('Magellan watcher stopped');
      this.refresh();
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to stop watcher: ${error}`);
    }
  }
}

class MonitorItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly description: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly command?: vscode.Command,
    public readonly icon?: string
  ) {
    super(label, collapsibleState);
    this.description = description;
    if (icon) {
      this.iconPath = new vscode.ThemeIcon(icon.replace('$(', '').replace(')', ''));
    }
    if (command) {
      this.command = command;
    }
  }
}
