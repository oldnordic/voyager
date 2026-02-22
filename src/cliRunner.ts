import * as vscode from 'vscode';
import { execFileSync } from 'child_process';
import * as path from 'path';
import * as os from 'os';
import { getBinaryPath } from './platform';

/**
 * CLI Response wrapper (matches Magellan's JsonResponse format)
 */
export interface CliResponse<T> {
    schema_version: string;
    execution_id: string;
    tool: string;
    timestamp: string;
    data: T;
}

/**
 * CLI Error response format
 */
export interface CliErrorResponse {
    error: string;
    message: string;
    code: string;
    remediation?: string;
}

/**
 * Result type for CLI operations
 */
export interface CliResult<T> {
    success: boolean;
    data?: T;
    error?: CliErrorResponse;
    executionId?: string;
}

/**
 * Options for running CLI commands
 */
export interface CliOptions {
    cwd?: string;
    timeout?: number;
    env?: Record<string, string>;
}

/**
 * CLI Runner - executes SQLiteGraph tools and parses JSON output
 */
export class CliRunner {
    private readonly dbPath: string;

    constructor(dbPath?: string) {
        this.dbPath = dbPath || vscode.workspace.getConfiguration('voyager').get<string>('database.path') || '.codemcp/codegraph.db';
    }

    /**
     * Run a CLI command and return parsed JSON response
     */
    async run<T>(
        tool: 'magellan' | 'llmgrep' | 'mirage' | 'splice',
        args: string[],
        options?: CliOptions
    ): Promise<CliResult<T>> {
        try {
            const binaryPath = getBinaryPath(tool);
            const allArgs = this.buildArgs(tool, args);

            // Add --db argument if not provided
            if (!args.includes('--db') && !args.includes('-d')) {
                allArgs.push('--db', this.dbPath);
            }

            // Ensure JSON output
            if (!allArgs.includes('--output')) {
                allArgs.push('--output', 'json');
            }

            const execOptions = {
                cwd: options?.cwd || vscode.workspace.rootPath,
                env: options?.env || process.env,
                timeout: options?.timeout || 30000,
                encoding: 'utf8' as BufferEncoding,
                stdio: ['ignore', 'pipe', 'pipe'] as ['ignore', 'pipe', 'pipe']
            };

            // Execute the command
            const { spawn } = require('child_process');
            const result = await this.spawnAsync(binaryPath, allArgs, execOptions);

            // Parse JSON response
            const response = JSON.parse(result.stdout) as CliResponse<T>;

            return {
                success: true,
                data: response.data,
                executionId: response.execution_id
            };

        } catch (error: any) {
            return this.handleError(error, tool);
        }
    }

    /**
     * Run command synchronously (blocking, for simple operations)
     */
    runSync<T>(
        tool: 'magellan' | 'llmgrep' | 'mirage' | 'splice',
        args: string[],
        options?: CliOptions
    ): CliResult<T> {
        try {
            const binaryPath = getBinaryPath(tool);
            const allArgs = this.buildArgs(tool, args);

            // Add --db argument if not provided
            if (!args.includes('--db') && !args.includes('-d')) {
                allArgs.push('--db', this.dbPath);
            }

            // Ensure JSON output
            if (!allArgs.includes('--output')) {
                allArgs.push('--output', 'json');
            }

            const execOptions = {
                cwd: options?.cwd || vscode.workspace.rootPath,
                env: options?.env || process.env,
                encoding: 'utf8' as BufferEncoding,
                stdio: ['ignore', 'pipe', 'ignore'] as ['ignore', 'pipe', 'ignore']
            };

            const stdout = execFileSync(binaryPath, allArgs, execOptions) as string;
            const response = JSON.parse(stdout) as CliResponse<T>;

            return {
                success: true,
                data: response.data,
                executionId: response.execution_id
            };

        } catch (error: any) {
            return this.handleError(error, tool);
        }
    }

    /**
     * Run a command in background (for watch mode)
     */
    spawnBackground(
        tool: 'magellan',
        args: string[],
        options?: CliOptions
    ): any {
        const binaryPath = getBinaryPath(tool);
        const allArgs = this.buildArgs(tool, args);

        // Add --db argument if not provided
        if (!args.includes('--db') && !args.includes('-d')) {
            allArgs.push('--db', this.dbPath);
        }

        const spawnOptions = {
            cwd: options?.cwd || vscode.workspace.rootPath,
            env: options?.env || process.env,
            detached: process.platform === 'win32' // Windows needs detached for background
        };

        const { spawn } = require('child_process');
        const child = spawn(binaryPath, allArgs, spawnOptions);

        if (process.platform === 'win32') {
            // On Windows, unref to detach
            child.unref();
        }

        return child;
    }

    /**
     * Build command arguments with platform-specific handling
     */
    private buildArgs(tool: string, args: string[]): string[] {
        // Add any tool-specific arguments here
        return [...args];
    }

    /**
     * Spawn a process asynchronously with timeout
     */
    private spawnAsync(
        command: string,
        args: string[],
        options: any
    ): Promise<{ stdout: string; stderr: string }> {
        return new Promise((resolve, reject) => {
            const { spawn } = require('child_process');
            const child = spawn(command, args, options);

            let stdout = '';
            let stderr = '';

            child.stdout?.on('data', (data: Buffer) => {
                stdout += data.toString();
            });

            child.stderr?.on('data', (data: Buffer) => {
                stderr += data.toString();
            });

            child.on('error', (error: Error) => {
                reject(error);
            });

            child.on('close', (code: number) => {
                if (code === 0) {
                    resolve({ stdout, stderr });
                } else {
                    reject(new Error(`Command failed with code ${code}: ${stderr || stdout}`));
                }
            });

            // Timeout handling
            if (options.timeout) {
                setTimeout(() => {
                    child.kill();
                    reject(new Error(`Command timed out after ${options.timeout}ms`));
                }, options.timeout);
            }
        });
    }

    /**
     * Handle CLI errors and return CliResult
     */
    private handleError(error: any, tool: 'magellan' | 'llmgrep' | 'mirage' | 'splice'): CliResult<never> {
        // Check if the binary exists
        const { existsSync } = require('fs');
        const binaryPath = getBinaryPath(tool);

        if (!existsSync(binaryPath)) {
            return {
                success: false,
                error: {
                    error: 'BinaryNotFound',
                    message: `${tool} binary not found at: ${binaryPath}`,
                    code: 'E001',
                    remediation: 'Install via `cargo install ${tool}` or enable bundled binaries in settings.'
                }
            };
        }

        // Try to parse CLI error response from stderr
        if (error.stderr) {
            try {
                const errorResponse = JSON.parse(error.stderr) as CliErrorResponse;
                return {
                    success: false,
                    error: errorResponse
                };
            } catch {
                // Not JSON, return generic error
            }
        }

        return {
            success: false,
            error: {
                error: 'CommandFailed',
                message: error.message || `Failed to run ${tool}`,
                code: 'E002'
            }
        };
    }
}

/**
 * Tool-specific runners with convenient methods
 */
export class MagellanRunner extends CliRunner {
    constructor(dbPath?: string) {
        super(dbPath);
    }

    /**
     * Check database status
     */
    status(): CliResult<MagellanStatus> {
        return this.runSync('magellan', ['status']);
    }

    /**
     * Start watcher
     */
    startWatcher(rootPath: string): any {
        return this.spawnBackground('magellan', ['watch', '--root', rootPath]);
    }

    /**
     * Find symbols by name
     */
    find(name: string, options?: { path?: string }): CliResult<SymbolMatch[]> {
        const args = ['find', '--name', name];
        if (options?.path) {
            args.push('--path', options.path);
        }
        return this.runSync('magellan', args);
    }

    /**
     * Initialize database
     */
    init(rootPath: string, include?: string[], force?: boolean): CliResult<{ symbol_count: number }> {
        const args = ['init', '--root', rootPath];
        if (include) {
            for (const path of include) {
                args.push('--include', path);
            }
        }
        if (force) {
            args.push('--force');
        }
        return this.runSync('magellan', args);
    }

    /**
     * Get references for a symbol
     */
    refs(name: string, filePath: string, direction?: 'in' | 'out'): CliResult<ReferenceMatch[]> {
        const args = ['refs', '--name', name, '--path', filePath];
        if (direction) {
            args.push('--direction', direction);
        }
        return this.runSync('magellan', args);
    }
}

export class LlmGrepRunner extends CliRunner {
    constructor(dbPath?: string) {
        super(dbPath);
    }

    /**
     * Search for symbols
     */
    search(query: string, options?: {
        kind?: string;
        path?: string;
        mode?: 'symbols' | 'references' | 'calls';
    }): CliResult<SearchResult[]> {
        const args = ['search', '--query', query];
        if (options?.kind) {
            args.push('--kind', options.kind);
        }
        if (options?.path) {
            args.push('--path', options.path);
        }
        if (options?.mode) {
            args.push('--mode', options.mode);
        }
        return this.runSync('llmgrep', args);
    }
}

export class MirageRunner extends CliRunner {
    constructor(dbPath?: string) {
        super(dbPath);
    }

    /**
     * Get CFG for a function
     */
    cfg(functionName: string): CliResult<CfgData> {
        return this.runSync('mirage', ['cfg', '--function', functionName]);
    }

    /**
     * Get execution paths
     */
    paths(functionName: string): CliResult<PathData> {
        return this.runSync('mirage', ['paths', '--function', functionName]);
    }

    /**
     * Get dominators
     */
    dominators(functionName: string): CliResult<DominatorData> {
        return this.runSync('mirage', ['dominators', '--function', functionName]);
    }

    /**
     * Get loops
     */
    loops(functionName: string): CliResult<LoopData> {
        return this.runSync('mirage', ['loops', '--function', functionName]);
    }

    /**
     * Get impact analysis for a symbol
     */
    impact(symbolName: string, depth?: number): CliResult<{ affected_symbols: any[], impact_level: string }> {
        const args = ['impact', '--symbol', symbolName];
        if (depth) {
            args.push('--depth', depth.toString());
        }
        return this.runSync('mirage', args);
    }
}

export class SpliceRunner extends CliRunner {
    constructor(dbPath?: string) {
        super(dbPath);
    }

    /**
     * Patch a function body
     */
    patch(filePath: string, symbolName: string, withContent: string): CliResult<PatchResult> {
        // Write content to temp file
        const { tmpdir } = require('os');
        const { writeFileSync } = require('fs');
        const { join } = require('path');
        const tempFile = join(tmpdir(), 'splice-patch.txt');
        writeFileSync(tempFile, withContent);

        const args = ['patch', '--file', filePath, '--symbol', symbolName, '--with', tempFile];
        return this.runSync('splice', args);
    }

    /**
     * Rename a symbol
     */
    rename(oldName: string, newName: string, filePath: string): CliResult<RenameResult> {
        const args = ['rename', '--old', oldName, '--new', newName, '--file', filePath];
        return this.runSync('splice', args);
    }
}

// Type definitions for CLI responses (will expand as needed)

export interface MagellanStatus {
    files: number;
    symbols: number;
    references: number;
    calls: number;
    database_path: string;
    schema_version: string;
}

export interface SymbolMatch {
    id: string;
    name: string;
    kind: string;
    path: string;
    line: number;
    column: number;
}

export interface ReferenceMatch {
    from_symbol: string;
    to_symbol: string;
    from_path: string;
    to_path: string;
    line: number;
    column: number;
}

export interface SearchResult {
    id: string;
    name: string;
    kind: string;
    path: string;
    line: number;
    column: number;
    score?: number;
}

export interface CfgData {
    function: string;
    blocks: CfgBlock[];
    edges: CfgEdge[];
}

export interface CfgBlock {
    id: number;
    line_start: number;
    line_end: number;
    is_entry: boolean;
    is_exit: boolean;
}

export interface CfgEdge {
    from: number;
    to: number;
    kind: string;
}

export interface PathData {
    function: string;
    paths: ExecutionPath[];
}

export interface ExecutionPath {
    id: string;
    blocks: number[];
    length: number;
}

export interface DominatorData {
    function: string;
    dominators: number[][];
}

export interface LoopData {
    function: string;
    loops: Loop[];
}

export interface Loop {
    header: number;
    blocks: number[];
    depth: number;
}

export interface PatchResult {
    file: string;
    symbol: string;
    success: boolean;
    lines_added: number;
    lines_removed: number;
}

export interface RenameResult {
    old_name: string;
    new_name: string;
    files_affected: number;
    references_updated: number;
}
