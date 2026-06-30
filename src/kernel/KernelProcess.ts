import { ChildProcess, spawn } from 'child_process';
import * as readline from 'readline';
import * as vscode from 'vscode';

export class KernelProcess implements vscode.Disposable {
  private process: ChildProcess | null = null;
  private lineReader: readline.Interface | null = null;
  private readonly listeners = new Set<(line: string) => void>();
  private readonly exitListeners = new Set<(code: number | null) => void>();

  constructor(private readonly kernelPath: string = '/home/mh/Projects/dnb/dartlab-kernel/bin/dartlab_kernel.dart') {}

  public start(): void {
    if (this.process) {
      return;
    }

    console.log(`Spawning Dart kernel: dart run ${this.kernelPath} --protocol`);
    
    // Spawn kernel process with '--protocol' flag to use stdin/stdout JSON-RPC
    this.process = spawn('dart', ['run', this.kernelPath, '--protocol'], {
      env: process.env,
    });

    this.process.stderr?.on('data', (data) => {
      console.error(`Kernel process stderr: ${data.toString()}`);
    });

    // Create line reader to read stdout line by line
    if (this.process.stdout) {
      this.lineReader = readline.createInterface({
        input: this.process.stdout,
        terminal: false,
      });

      this.lineReader.on('line', (line) => {
        this.notifyLine(line);
      });
    }

    this.process.on('error', (err) => {
      console.error('Kernel process error:', err);
    });

    this.process.on('exit', (code) => {
      console.log(`Kernel process exited with code ${code}`);
      this.process = null;
      this.lineReader?.close();
      this.lineReader = null;
      this.notifyExit(code);
    });
  }

  public send(line: string): void {
    if (!this.process || !this.process.stdin) {
      throw new Error('Kernel process is not running');
    }
    this.process.stdin.write(line + '\n');
  }

  public onLine(callback: (line: string) => void): vscode.Disposable {
    this.listeners.add(callback);
    return {
      dispose: () => this.listeners.delete(callback),
    };
  }

  public onExit(callback: (code: number | null) => void): vscode.Disposable {
    this.exitListeners.add(callback);
    return {
      dispose: () => this.exitListeners.delete(callback),
    };
  }

  private notifyLine(line: string) {
    for (const listener of this.listeners) {
      try {
        listener(line);
      } catch (err) {
        console.error('Error in line listener:', err);
      }
    }
  }

  private notifyExit(code: number | null) {
    for (const listener of this.exitListeners) {
      try {
        listener(code);
      } catch (err) {
        console.error('Error in exit listener:', err);
      }
    }
  }

  public isAlive(): boolean {
    return this.process !== null;
  }

  public dispose(): void {
    this.shutdown();
  }

  public shutdown(): void {
    if (this.process) {
      this.process.kill();
      this.process = null;
    }
    this.lineReader?.close();
    this.lineReader = null;
    this.listeners.clear();
    this.exitListeners.clear();
  }
}
