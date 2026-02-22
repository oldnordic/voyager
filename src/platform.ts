import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { execFileSync } from 'child_process';

/**
 * Platform detection and binary path resolution
 */

export enum Platform {
    Windows = 'windows',
    Linux = 'linux',
    MacOS = 'darwin'
}

export function getCurrentPlatform(): Platform {
    const platform = os.platform();
    switch (platform) {
        case 'win32':
            return Platform.Windows;
        case 'darwin':
            return Platform.MacOS;
        case 'linux':
            return Platform.Linux;
        default:
            throw new Error(`Unsupported platform: ${platform}`);
    }
}

export function getPlatformDisplayName(): string {
    const platform = getCurrentPlatform();
    switch (platform) {
        case Platform.Windows:
            return 'Windows';
        case Platform.Linux:
            return 'Linux';
        case Platform.MacOS:
            return 'macOS';
    }
}

/**
 * Get the bundled binary path for a tool
 */
export function getBundledBinaryPath(tool: 'magellan' | 'llmgrep' | 'mirage' | 'splice'): string {
    const platform = getCurrentPlatform();
    const extensionPath = vscode.extensions.getExtension('oldnordic.voyager')?.extensionPath;
    if (!extensionPath) {
        throw new Error('Voyager extension path not found');
    }

    const binaryName = tool + (platform === Platform.Windows ? '.exe' : '');
    return path.join(extensionPath, 'binaries', platform, binaryName);
}

/**
 * Get the effective binary path (bundled or user-configured)
 */
export function getBinaryPath(tool: 'magellan' | 'llmgrep' | 'mirage' | 'splice'): string {
    const config = vscode.workspace.getConfiguration('voyager');

    // Check if user has overridden the path
    const userPath = config.get<string>(`${tool}.path`);
    if (userPath) {
        return userPath;
    }

    // Check if bundled binaries are enabled
    const useBundled = config.get<boolean>('bundledBinaries', true);
    if (useBundled) {
        const bundledPath = getBundledBinaryPath(tool);
        if (fs.existsSync(bundledPath)) {
            return bundledPath;
        }
        // Bundled binary not found, fall through to system PATH
    }

    // Default: use tool name from system PATH
    return tool;
}

/**
 * Check if all required binaries are available
 */
export async function checkBinaries(): Promise<{
    found: boolean;
    tools: { tool: string; path: string; exists: boolean }[];
}> {
    const tools: Array<'magellan' | 'llmgrep' | 'mirage' | 'splice'> = ['magellan', 'llmgrep', 'mirage', 'splice'];
    const results = [];

    for (const tool of tools) {
        try {
            const binaryPath = getBinaryPath(tool);
            const exists = fs.existsSync(binaryPath);
            results.push({ tool, path: binaryPath, exists });
        } catch (e) {
            results.push({ tool, path: '(error)', exists: false });
        }
    }

    const allFound = results.every(r => r.exists);
    return { found: allFound, tools: results };
}

/**
 * Binary information for display
 */
export interface BinaryInfo {
    tool: string;
    path: string;
    exists: boolean;
    version?: string;
}

/**
 * Get detailed binary information
 */
export async function getBinaryInfo(): Promise<BinaryInfo[]> {
    const tools: Array<'magellan' | 'llmgrep' | 'mirage' | 'splice'> = ['magellan', 'llmgrep', 'mirage', 'splice'];
    const results: BinaryInfo[] = [];

    for (const tool of tools) {
        const binaryPath = getBinaryPath(tool);
        const exists = fs.existsSync(binaryPath);
        let version: string | undefined;

        if (exists) {
            // Try to get version by running the binary (using execFileSync for security)
            try {
                const output = execFileSync(binaryPath, ['--version'], {
                    encoding: 'utf8',
                    stdio: ['ignore', 'pipe', 'ignore']
                });
                const match = output.match(/(\d+\.\d+\.\d+)/);
                if (match) {
                    version = match[1];
                }
            } catch {
                // Version check failed, but binary exists
            }
        }

        results.push({
            tool,
            path: binaryPath,
            exists,
            version
        });
    }

    return results;
}
