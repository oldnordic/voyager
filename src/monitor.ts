import * as vscode from 'vscode';
import { MagellanRunner } from './cliRunner';
import { getBinaryPath } from './platform';
import { existsSync } from 'fs';

/**
 * Watcher state
 */
export enum WatcherState {
    Stopped = 'stopped',
    Starting = 'starting',
    Running = 'running',
    Stopping = 'stopping',
    Error = 'error'
}

/**
 * Monitor data from Magellan status
 */
export interface MonitorData {
    platform: string;
    watcherState: WatcherState;
    database: {
        exists: boolean;
        files: number;
        symbols: number;
        references: number;
        calls: number;
        schema: string;
    } | null;
    watcher: {
        pid?: number;
        uptime?: string;
    } | null;
}

/**
 * Monitor Panel - Manages Magellan watcher and provides live updates
 */
export class MonitorPanel {
    private state: WatcherState = WatcherState.Stopped;
    private watcherProcess: any = null;
    private watcherPid?: number;
    private watcherStartTime?: number;
    private updateInterval?: NodeJS.Timeout;
    private magellan: MagellanRunner;
    private outputChannel: vscode.OutputChannel;

    constructor() {
        const config = vscode.workspace.getConfiguration('voyager');
        const dbPath = config.get<string>('database.path') || '.codemcp/codegraph.db';
        this.magellan = new MagellanRunner(dbPath);
        this.outputChannel = vscode.window.createOutputChannel('Voyager Monitor');
    }

    /**
     * Get current monitor data
     */
    async getData(): Promise<MonitorData> {
        const dbData = await this.getDatabaseStatus();
        const watcherData = this.getWatcherData();

        return {
            platform: this.getPlatform(),
            watcherState: this.state,
            database: dbData,
            watcher: watcherData
        };
    }

    /**
     * Start the Magellan watcher
     */
    async startWatcher(): Promise<boolean> {
        if (this.state === WatcherState.Running) {
            vscode.window.showInformationMessage('Watcher is already running');
            return true;
        }

        this.state = WatcherState.Starting;
        this.refresh();

        const config = vscode.workspace.getConfiguration('voyager');
        const rootPath = config.get<string>('watch.root') || './src';

        // Check if magellan binary exists
        const magellanPath = getBinaryPath('magellan');
        if (!existsSync(magellanPath)) {
            vscode.window.showErrorMessage(
                `Magellan binary not found at: ${magellanPath}`,
                'Check Binaries'
            );
            this.state = WatcherState.Error;
            this.refresh();
            return false;
        }

        try {
            // Spawn watcher in background
            this.watcherProcess = this.magellan.startWatcher(rootPath);
            this.watcherPid = this.watcherProcess.pid;
            this.watcherStartTime = Date.now();

            this.outputChannel.appendLine(`Starting watcher: ${magellanPath} watch --root ${rootPath} --db ...`);
            this.outputChannel.show(true);

            // Start status update polling
            this.startPolling();

            this.state = WatcherState.Running;
            this.refresh();

            vscode.window.showInformationMessage(`Magellan watcher started on ${rootPath}`);
            return true;

        } catch (error: any) {
            this.outputChannel.appendLine(`Failed to start watcher: ${error.message}`);
            this.state = WatcherState.Error;
            this.refresh();
            vscode.window.showErrorMessage(`Failed to start watcher: ${error.message}`);
            return false;
        }
    }

    /**
     * Stop the Magellan watcher
     */
    async stopWatcher(): Promise<boolean> {
        if (this.state === WatcherState.Stopped) {
            vscode.window.showInformationMessage('Watcher is not running');
            return true;
        }

        this.state = WatcherState.Stopping;
        this.refresh();

        try {
            if (this.watcherProcess) {
                // Kill the watcher process using the child's built-in kill method
                // This works cross-platform without spawning external processes
                this.watcherProcess.kill('SIGTERM');

                // Force kill if process doesn't exit gracefully within 5 seconds
                const forceKillTimeout = setTimeout(() => {
                    if (this.watcherProcess && !this.watcherProcess.killed) {
                        this.watcherProcess.kill('SIGKILL');
                    }
                }, 5000);

                // Clear the force kill timeout when process exits
                this.watcherProcess.once('exit', () => {
                    clearTimeout(forceKillTimeout);
                });

                this.watcherProcess = null;
                this.watcherPid = undefined;
                this.watcherStartTime = undefined;
            }

            this.stopPolling();

            this.state = WatcherState.Stopped;
            this.refresh();

            vscode.window.showInformationMessage('Magellan watcher stopped');
            return true;

        } catch (error: any) {
            this.outputChannel.appendLine(`Failed to stop watcher: ${error.message}`);
            this.state = WatcherState.Error;
            this.refresh();
            vscode.window.showErrorMessage(`Failed to stop watcher: ${error.message}`);
            return false;
        }
    }

    /**
     * Toggle watcher on/off
     */
    async toggleWatcher(): Promise<boolean> {
        if (this.state === WatcherState.Running) {
            return this.stopWatcher();
        } else {
            return this.startWatcher();
        }
    }

    /**
     * Get database status from Magellan
     */
    private async getDatabaseStatus(): Promise<MonitorData['database']> {
        const result = this.magellan.status();

        if (result.success && result.data) {
            const data = result.data;
            return {
                exists: true,
                files: data.files,
                symbols: data.symbols,
                references: data.references,
                calls: data.calls,
                schema: data.schema_version
            };
        }

        return null;
    }

    /**
     * Get watcher data
     */
    private getWatcherData(): MonitorData['watcher'] {
        if (this.state === WatcherState.Running && this.watcherStartTime) {
            const uptime = Date.now() - this.watcherStartTime;
            const uptimeStr = this.formatUptime(uptime);

            return {
                pid: this.watcherPid,
                uptime: uptimeStr
            };
        }
        return null;
    }

    /**
     * Start polling for status updates
     */
    private startPolling(): void {
        // Update every 2 seconds
        this.updateInterval = setInterval(() => {
            this.refresh();
        }, 2000);
    }

    /**
     * Stop polling
     */
    private stopPolling(): void {
        if (this.updateInterval) {
            clearInterval(this.updateInterval);
            this.updateInterval = undefined;
        }
    }

    /**
     * Refresh the monitor panel (fires tree data change event)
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
     * Get platform name
     */
    private getPlatform(): string {
        const platform = process.platform;
        switch (platform) {
            case 'win32': return 'Windows';
            case 'darwin': return 'macOS';
            case 'linux': return 'Linux';
            default: return platform;
        }
    }

    /**
     * Format uptime in human-readable form
     */
    private formatUptime(ms: number): string {
        const seconds = Math.floor(ms / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);

        if (hours > 0) {
            return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
        } else if (minutes > 0) {
            return `${minutes}m ${seconds % 60}s`;
        } else {
            return `${seconds}s`;
        }
    }

    /**
     * Dispose resources
     */
    dispose(): void {
        this.stopPolling();
        if (this.watcherProcess && this.state === WatcherState.Running) {
            this.stopWatcher();
        }
        this.outputChannel.dispose();
    }
}
