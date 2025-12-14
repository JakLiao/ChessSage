import { Move } from 'chess.js';

export interface EngineLine {
  id: number;
  depth: number;
  score: number; // Centipawns. Positive = White advantage.
  mate?: number; // Moves to mate
  pv: string[]; // UCI moves
  pvSan?: string[]; // SAN moves (calculated later)
}

export interface StrategicInsight {
  lineId: number;
  title: string; // e.g. "White Advantage"
  description: string; // e.g. "Solidifies center control"
  riskLevel: 'safe' | 'risk' | 'trap';
}

export interface AnalysisState {
  lines: EngineLine[];
  insights: Record<number, StrategicInsight>;
  isAnalyzing: boolean;
  depth: number;
}

export enum AnalysisMode {
  FAST = 15,
  DEEP = 30
}

export interface StockfishMessage {
  topic: 'info' | 'bestmove';
  data: any;
}