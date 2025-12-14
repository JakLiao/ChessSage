import { EngineLine } from '../types';

/**
 * A wrapper service for Stockfish.
 * Since we cannot guarantee the presence of 'stockfish.js' in this generated environment,
 * this service includes a "Simulation Mode" that mimics engine behavior for demonstration.
 */
class StockfishService {
  private worker: Worker | null = null;
  private onMessageCallback: ((lines: EngineLine[]) => void) | null = null;
  private isSimulating: boolean = true; // Default to sim if worker fails
  private currentLines: Map<number, EngineLine> = new Map();

  constructor() {
    try {
      // Attempt to load stockfish from root. Users would place stockfish.js there.
      this.worker = new Worker('/stockfish.js');
      this.isSimulating = false;
      
      this.worker.onmessage = (event) => {
        const line = event.data;
        if (line.startsWith('info') && line.includes(' pv ')) {
          this.parseInfoLine(line);
        }
      };

      this.initEngine();
    } catch (e) {
      console.warn("Stockfish worker not found or failed to load. Using Simulation Mode for demo.");
      this.isSimulating = true;
    }
  }

  private initEngine() {
    if (this.worker) {
      this.worker.postMessage('uci');
      this.worker.postMessage('setoption name MultiPV value 3');
      this.worker.postMessage('isready');
    }
  }

  public setCallback(cb: (lines: EngineLine[]) => void) {
    this.onMessageCallback = cb;
  }

  public setDepth(depth: number) {
    // Engine config update if needed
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

  // --- Real Engine Parsing ---

  private parseInfoLine(line: string) {
    // Example: info depth 10 seldepth 15 multipv 1 score cp 45 nodes 1234 pv e2e4 c7c5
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
      score = mate > 0 ? 10000 : -10000; // Force sort order
    }

    // Extract PV
    const pv = parts.slice(pvIndex + 1);

    const engineLine: EngineLine = {
      id,
      depth,
      score: parts[scoreIndex - 1] === 'lowerbound' || parts[scoreIndex-1] === 'upperbound' ? score : score, 
      mate,
      pv
    };

    this.currentLines.set(id, engineLine);
    this.emitLines();
  }

  private emitLines() {
    if (this.onMessageCallback) {
      // Convert map to array and sort by score (descending for white, technically engine handles relative usually)
      const lines = Array.from(this.currentLines.values()).sort((a, b) => b.score - a.score);
      this.onMessageCallback(lines);
    }
  }

  // --- Simulation for Demo Purpose ---
  // This ensures the UI works perfectly even without the WASM file
  private simulationTimeout: any;

  private simulateAnalysis(fen: string, targetDepth: number) {
    if (this.simulationTimeout) clearTimeout(this.simulationTimeout);

    // Mock different scenarios based on random seed from FEN length
    const isWhiteTurn = fen.includes(' w ');
    const multiplier = isWhiteTurn ? 1 : -1;

    // Generate 3 hypothetical lines
    const mockLines: EngineLine[] = [
      { id: 1, depth: 0, score: 0.5 * 100 * multiplier, pv: [] },
      { id: 2, depth: 0, score: 0.1 * 100 * multiplier, pv: [] },
      { id: 3, depth: 0, score: -0.8 * 100 * multiplier, pv: [] },
    ];

    let currentDepth = 1;
    const step = () => {
      currentDepth += Math.floor(Math.random() * 3) + 1;
      
      mockLines.forEach(l => {
        l.depth = Math.min(currentDepth, targetDepth);
        // Jitter score
        l.score += (Math.random() * 20 - 10); 
      });

      // Generate fake PVs (UCI) for visualization if it's the starting position
      // For random positions, we leave PV empty to avoid invalid move errors
      // The UI must handle empty PVs gracefully.
      if (fen.includes("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR")) {
         mockLines[0].pv = ['e2e4', 'c7c5', 'g1f3'];
         mockLines[1].pv = ['d2d4', 'd7d5', 'c2c4'];
         mockLines[2].pv = ['g1f3', 'd7d5', 'g2g3'];
      } else {
         // Reset PVs for non-start positions in simulation mode to avoid stale arrows
         mockLines.forEach(l => l.pv = []);
      }

      this.currentLines.clear();
      mockLines.forEach(l => this.currentLines.set(l.id, { ...l }));
      this.emitLines();

      if (currentDepth < targetDepth) {
        this.simulationTimeout = setTimeout(step, 400); // Simulate calculation time
      }
    };

    step();
  }
}

export const stockfishService = new StockfishService();