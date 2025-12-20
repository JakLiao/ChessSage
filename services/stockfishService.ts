import { EngineLine } from '../types';

/**
 * A wrapper service for Stockfish.
 * Dynamically loads Stockfish from a CDN to ensure functionality in environments 
 * where local static files are not available.
 */
class StockfishService {
  private worker: Worker | null = null;
  private onMessageCallback: ((lines: EngineLine[]) => void) | null = null;
  private isSimulating: boolean = true; 
  private currentLines: Map<number, EngineLine> = new Map();
  private stockfishCdnUrl = 'https://cdn.jsdelivr.net/npm/stockfish@11.0.0/src/stockfish.js';

  constructor() {
    this.initEngineWithRetry();
  }

  private async initEngineWithRetry() {
    try {
      console.log("Attempting to load Stockfish engine from CDN...");
      const response = await fetch(this.stockfishCdnUrl);
      if (!response.ok) throw new Error("Failed to fetch Stockfish from CDN");
      
      const script = await response.text();
      const blob = new Blob([script], { type: 'application/javascript' });
      const workerUrl = URL.createObjectURL(blob);
      
      this.worker = new Worker(workerUrl);
      this.isSimulating = false;

      this.worker.onmessage = (event) => {
        const line = event.data;
        if (typeof line === 'string' && line.startsWith('info') && line.includes(' pv ')) {
          this.parseInfoLine(line);
        }
      };

      // UCI Standard Init
      this.worker.postMessage('uci');
      this.worker.postMessage('setoption name MultiPV value 3');
      this.worker.postMessage('isready');
      
      console.log("Stockfish Engine loaded successfully via CDN.");
    } catch (e) {
      console.error("Stockfish loading failed. Falling back to Simulation Mode.", e);
      this.isSimulating = true;
    }
  }

  public setCallback(cb: (lines: EngineLine[]) => void) {
    this.onMessageCallback = cb;
  }

  public analyze(fen: string, depth: number) {
    this.currentLines.clear();

    if (!this.isSimulating && this.worker) {
      this.worker.postMessage('stop');
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go depth ${depth}`);
    } else {
      this.simulateAnalysis(fen, depth);
    }
  }

  private parseInfoLine(line: string) {
    const parts = line.split(' ');
    
    let multipvIndex = parts.indexOf('multipv');
    let depthIndex = parts.indexOf('depth');
    let scoreIndex = parts.indexOf('score');
    let pvIndex = parts.indexOf('pv');

    if (multipvIndex === -1 || pvIndex === -1) return;

    const id = parseInt(parts[multipvIndex + 1]);
    const depth = parseInt(parts[depthIndex + 1]);
    
    let score = 0;
    let mate = undefined;

    if (parts[scoreIndex + 1] === 'cp') {
      score = parseInt(parts[scoreIndex + 2]);
    } else if (parts[scoreIndex + 1] === 'mate') {
      mate = parseInt(parts[scoreIndex + 2]);
      score = mate > 0 ? 10000 : -10000;
    }

    const pv = parts.slice(pvIndex + 1);

    const engineLine: EngineLine = {
      id,
      depth,
      score, 
      mate,
      pv
    };

    this.currentLines.set(id, engineLine);
    this.emitLines();
  }

  private emitLines() {
    if (this.onMessageCallback) {
      const lines = Array.from(this.currentLines.values()).sort((a, b) => b.score - a.score);
      this.onMessageCallback(lines);
    }
  }

  // --- Optimized Simulation for Demo Purpose ---
  private simulationTimeout: any;

  private simulateAnalysis(fen: string, targetDepth: number) {
    if (this.simulationTimeout) clearTimeout(this.simulationTimeout);

    const isWhiteTurn = fen.includes(' w ');
    const multiplier = isWhiteTurn ? 1 : -1;

    const mockLines: EngineLine[] = [
      { id: 1, depth: 0, score: 50 * multiplier, pv: [] },
      { id: 2, depth: 0, score: 10 * multiplier, pv: [] },
      { id: 3, depth: 0, score: -80 * multiplier, pv: [] },
    ];

    let currentDepth = 1;
    const step = () => {
      currentDepth += Math.floor(Math.random() * 2) + 1;
      
      mockLines.forEach(l => {
        l.depth = Math.min(currentDepth, targetDepth);
        l.score += (Math.random() * 10 - 5); 
      });

      // Simple heuristic PV generator for start position simulation
      if (fen.includes("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR")) {
         mockLines[0].pv = ['e2e4', 'c7c5', 'g1f3'];
         mockLines[1].pv = ['d2d4', 'd7d5', 'c2c4'];
         mockLines[2].pv = ['g1f3', 'd7d5', 'g2g3'];
      }

      this.currentLines.clear();
      mockLines.forEach(l => this.currentLines.set(l.id, { ...l }));
      this.emitLines();

      if (currentDepth < targetDepth) {
        this.simulationTimeout = setTimeout(step, 500);
      }
    };

    step();
  }
}

export const stockfishService = new StockfishService();