import * as vscode from "vscode";
import { EXTENSION_NAME } from "../constants";

export type LogLevel = "debug" | "info" | "warn" | "error";

class Logger {
  private readonly channel: vscode.OutputChannel;
  private static instance: Logger;

  private constructor() {
    this.channel = vscode.window.createOutputChannel(EXTENSION_NAME);
  }

  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  private format(level: LogLevel, message: string, data?: unknown): string {
    const ts = new Date().toISOString();
    const dataStr = data !== undefined ? `\n${JSON.stringify(data, null, 2)}` : "";
    return `[${ts}] [${level.toUpperCase()}] ${message}${dataStr}`;
  }

  debug(message: string, data?: unknown): void {
    this.channel.appendLine(this.format("debug", message, data));
  }

  info(message: string, data?: unknown): void {
    this.channel.appendLine(this.format("info", message, data));
  }

  warn(message: string, data?: unknown): void {
    this.channel.appendLine(this.format("warn", message, data));
  }

  error(message: string, error?: unknown): void {
    const errData = error instanceof Error
      ? { message: error.message, stack: error.stack }
      : error;
    this.channel.appendLine(this.format("error", message, errData));
  }

  show(): void {
    this.channel.show();
  }

  dispose(): void {
    this.channel.dispose();
  }
}

export const logger = Logger.getInstance();
