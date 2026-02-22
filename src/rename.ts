import * as vscode from 'vscode';
import { SpliceRunner } from './cliRunner';
import { getBinaryPath } from './platform';
import { existsSync } from 'fs';

/**
 * Rename change information
 */
export interface RenameChange {
    filePath: string;
    oldName: string;
    newName: string;
    line?: number;
    preview?: string;
}

/**
 * Rename result with affected files
 */
export interface RenameResult {
    oldName: string;
    newName: string;
    filesAffected: number;
    referencesUpdated: number;
    changes: RenameChange[];
}

/**
 * Rename Panel - Manages symbol rename with splice
 */
export class RenamePanel {
    private runner: SpliceRunner;
    private outputChannel: vscode.OutputChannel;
    private currentPreview?: RenameResult;

    constructor() {
        const config = vscode.workspace.getConfiguration('voyager');
        const dbPath = config.get<string>('database.path') || '.codemcp/codegraph.db';
        this.runner = new SpliceRunner(dbPath);
        this.outputChannel = vscode.window.createOutputChannel('Voyager Rename');
    }

    /**
     * Open rename dialog for a symbol
     */
    async openRename(): Promise<void> {
        if (!this.checkBinary()) {
            return;
        }

        // Get symbol name from user or cursor
        const symbolInfo = await this.getSymbolFromContext();
        if (!symbolInfo) {
            return;
        }

        const { symbolName, filePath } = symbolInfo;

        // Prompt for new name
        const newName = await vscode.window.showInputBox({
            placeHolder: 'new_symbol_name',
            prompt: `Enter new name for "${symbolName}"`,
            value: symbolName,
            validateInput: (value) => {
                if (!value || value.trim().length === 0) {
                    return 'New name cannot be empty';
                }
                if (value === symbolName) {
                    return 'New name must be different';
                }
                return null;
            }
        });

        if (!newName || newName === symbolName) {
            return; // User cancelled or entered same name
        }

        // Preview changes before applying
        await this.previewRename(symbolName, newName, filePath);
    }

    /**
     * Get symbol name from current context or prompt user
     */
    private async getSymbolFromContext(): Promise<{ symbolName: string; filePath: string } | undefined> {
        const editor = vscode.window.activeTextEditor;
        let defaultName = '';
        let filePath = '';

        // Try to get symbol from cursor position
        if (editor) {
            const document = editor.document;
            filePath = document.uri.fsPath;
            const position = editor.selection.active;
            const wordRange = document.getWordRangeAtPosition(position);
            const line = document.lineAt(position).text;

            if (wordRange) {
                defaultName = document.getText(wordRange);
            }
        }

        // Prompt for symbol name and file
        const symbolName = await vscode.window.showInputBox({
            placeHolder: 'symbol_name',
            prompt: 'Enter symbol name to rename (fully qualified if ambiguous)',
            value: defaultName
        });

        if (!symbolName) {
            return undefined;
        }

        // If no file is open, ask for file path
        if (!filePath) {
            const fileInput = await vscode.window.showInputBox({
                placeHolder: 'src/module.rs',
                prompt: 'Enter file path containing the symbol (for disambiguation)'
            });
            if (fileInput) {
                filePath = fileInput;
            }
        }

        if (!filePath) {
            vscode.window.showWarningMessage('File path is required for rename');
            return undefined;
        }

        return { symbolName, filePath };
    }

    /**
     * Preview rename changes before applying
     */
    private async previewRename(oldName: string, newName: string, filePath: string): Promise<void> {
        const result = this.runner.rename(oldName, newName, filePath);

        if (!result.success) {
            this.outputChannel.appendLine(`Rename preview failed: ${result.error?.message || 'Unknown error'}`);
            this.outputChannel.show(true);
            vscode.window.showErrorMessage(`Rename failed: ${result.error?.message || 'Unknown error'}`);
            return;
        }

        const data = result.data;
        if (!data) {
            vscode.window.showErrorMessage('No data returned from rename command');
            return;
        }

        // Store preview for confirmation
        this.currentPreview = {
            oldName,
            newName,
            filesAffected: data.files_affected,
            referencesUpdated: data.references_updated,
            changes: []
        };

        // Show preview dialog
        const message = `
Rename: ${oldName} → ${newName}

Files affected: ${data.files_affected}
References updated: ${data.references_updated}

Do you want to apply these changes?
`.trim();

        const selection = await vscode.window.showWarningMessage(
            message,
            { modal: true },
            'Apply',
            'Cancel'
        );

        if (selection === 'Apply') {
            vscode.window.showInformationMessage(
                `Renamed ${oldName} to ${newName} in ${data.files_affected} files`
            );
        }
    }

    /**
     * Apply a rename operation (for bulk operations)
     */
    async applyRename(oldName: string, newName: string, filePath: string): Promise<boolean> {
        const result = this.runner.rename(oldName, newName, filePath);

        if (!result.success) {
            this.outputChannel.appendLine(`Rename failed: ${result.error?.message || 'Unknown error'}`);
            this.outputChannel.show(true);
            vscode.window.showErrorMessage(`Rename failed: ${result.error?.message || 'Unknown error'}`);
            return false;
        }

        const data = result.data;
        vscode.window.showInformationMessage(
            `Renamed ${oldName} to ${newName} in ${data?.files_affected || 0} files (${data?.references_updated || 0} references)`
        );

        return true;
    }

    /**
     * Find references for a symbol (for preview)
     */
    async findReferences(symbolName: string, filePath: string): Promise<void> {
        // This would use Magellan's refs command
        // For now, just show a message
        vscode.window.showInformationMessage(`Finding references for ${symbolName} in ${filePath}...`);
    }

    /**
     * Get quick rename from cursor position
     */
    async quickRename(): Promise<void> {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showWarningMessage('No file is active');
            return;
        }

        const document = editor.document;
        const position = editor.selection.active;
        const wordRange = document.getWordRangeAtPosition(position);

        if (!wordRange) {
            vscode.window.showWarningMessage('No symbol at cursor position');
            return;
        }

        const oldName = document.getText(wordRange);
        const filePath = document.uri.fsPath;

        // Quick rename - prompt for new name immediately
        const newName = await vscode.window.showInputBox({
            placeHolder: 'new_name',
            prompt: `Rename "${oldName}" to:`,
            value: oldName,
            validateInput: (value) => {
                if (!value || value.trim().length === 0) {
                    return 'New name cannot be empty';
                }
                if (value === oldName) {
                    return 'New name must be different';
                }
                return null;
            }
        });

        if (!newName || newName === oldName) {
            return;
        }

        await this.applyRename(oldName, newName, filePath);
    }

    /**
     * Check if splice binary exists
     */
    private checkBinary(): boolean {
        const splicePath = getBinaryPath('splice');
        if (!existsSync(splicePath)) {
            vscode.window.showErrorMessage(
                `splice binary not found at: ${splicePath}`,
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
        this.outputChannel.dispose();
    }
}
