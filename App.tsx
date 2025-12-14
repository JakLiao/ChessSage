import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Chess, Move } from 'chess.js';
import { Settings, RefreshCw, Zap, Layers, Trophy, PlayCircle } from 'lucide-react';
import ChessBoardWrapper from './components/ChessBoard.tsx';
import AnalysisPanel from './components/AnalysisPanel.tsx';
import { stockfishService } from './services/stockfishService';
import { getStrategicInsights } from './services/geminiService';
import { AnalysisState, AnalysisMode, EngineLine } from './types';

const App: React.FC = () => {
  const [game, setGame] = useState(new Chess());
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>(AnalysisMode.FAST);
  
  // Analysis State
  const [analysis, setAnalysis] = useState<AnalysisState>({
    lines: [],
    insights: {},
    isAnalyzing: false,
    depth: 0
  });

  // Preview / Simulation State
  const [previewLineId, setPreviewLineId] = useState<number | null>(null);
  const [previewGame, setPreviewGame] = useState<Chess | null>(null);
  const simulationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Initialize Stockfish Listener
  useEffect(() => {
    stockfishService.setCallback((lines) => {
      setAnalysis(prev => ({
        ...prev,
        lines,
        // Update depth from the first line if available, or keep existing
        depth: lines.length > 0 ? lines[0].depth : prev.depth,
        isAnalyzing: lines.length > 0 && lines[0].depth < analysisMode 
      }));
    });
  }, [analysisMode]);

  // Trigger Analysis on Move
  useEffect(() => {
    // Reset Analysis
    setAnalysis({ lines: [], insights: {}, isAnalyzing: true, depth: 0 });
    // Keep preview active if it exists, don't reset unless game changes
    if (!previewGame) {
        setPreviewLineId(null);
        if(simulationTimerRef.current) clearTimeout(simulationTimerRef.current);
    }

    // Always analyze the MAIN game for now. 
    // If we want to analyze the simulation, we'd need to debounce it and handle the auto-play churn.
    stockfishService.analyze(game.fen(), analysisMode);
  }, [game, analysisMode]); 


  // Trigger Gemini when analysis stabilizes (e.g., depth > 10)
  useEffect(() => {
    // Debounce/Check logic to avoid calling API on every depth update
    // Only call if we have lines, haven't called yet for this position (empty insights), and depth is sufficient
    if (analysis.lines.length > 0 && Object.keys(analysis.insights).length === 0 && analysis.depth >= 10) {
       const fetchInsights = async () => {
          const insights = await getStrategicInsights(game.fen(), analysis.lines, game.turn());
          setAnalysis(prev => ({ ...prev, insights }));
       };
       fetchInsights();
    }
  }, [analysis.lines, analysis.depth, game]);


  const makeMove = useCallback((sourceSquare: string, targetSquare: string) => {
    // Check if we are in preview/simulation mode
    if (previewGame) {
      // User wants to interact with the simulation board
      // Stop the auto-play timer so they can take control
      if (simulationTimerRef.current) clearTimeout(simulationTimerRef.current);

      try {
        const gameCopy = new Chess(previewGame.fen());
        const move = gameCopy.move({
          from: sourceSquare,
          to: targetSquare,
          promotion: 'q',
        });
        
        if (move) {
          setPreviewGame(gameCopy);
          // Optional: We could trigger a new analysis here for the preview state
          // but that requires refactoring the analysis effect. 
          // For now, this satisfies "allow moving pieces".
          return true;
        }
      } catch (e) {
        return false;
      }
      return false;
    }

    // Normal Game Mode
    try {
      // Crucial: Create a new instance BEFORE moving to avoid mutating the current state reference directly
      const gameCopy = new Chess(game.fen());
      const move = gameCopy.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: 'q',
      });
      
      if (move) {
        setGame(gameCopy);
        return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  }, [game, previewGame]);

  const handlePreviewLine = (line: EngineLine) => {
    if (previewLineId === line.id) {
        // Cancel preview
        setPreviewLineId(null);
        setPreviewGame(null);
        if(simulationTimerRef.current) clearTimeout(simulationTimerRef.current);
        return;
    }

    setPreviewLineId(line.id);
    
    // Start Simulation sequence
    const simGame = new Chess(game.fen());
    setPreviewGame(new Chess(simGame.fen())); // Set initial state
    
    let moveIndex = 0;
    
    const playNextMove = () => {
        if (moveIndex >= line.pv.length || moveIndex >= 6) { // Limit to 6 ply
            // Reset to start of sim or stop? Let's just stop at end state
            return;
        }

        const moveUCI = line.pv[moveIndex];
        // Parse UCI (e2e4)
        const from = moveUCI.substring(0, 2);
        const to = moveUCI.substring(2, 4);
        
        try {
            simGame.move({ from, to, promotion: 'q' });
            setPreviewGame(new Chess(simGame.fen()));
            moveIndex++;
            simulationTimerRef.current = setTimeout(playNextMove, 800); // 800ms per move
        } catch (e) {
            console.error("Invalid preview move", moveUCI);
        }
    };

    if(simulationTimerRef.current) clearTimeout(simulationTimerRef.current);
    playNextMove();
  };

  const toggleAnalysisMode = () => {
    setAnalysisMode(prev => prev === AnalysisMode.FAST ? AnalysisMode.DEEP : AnalysisMode.FAST);
  };

  const resetGame = () => {
    setGame(new Chess());
    setPreviewGame(null);
    setPreviewLineId(null);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex flex-col md:flex-row p-4 gap-4 overflow-hidden">
      
      {/* Left Column: Board & Controls */}
      <div className="flex-1 flex flex-col items-center justify-center max-w-3xl mx-auto w-full gap-6">
        
        {/* Header */}
        <div className="w-full flex flex-col md:flex-row justify-between items-center bg-slate-900/50 p-4 rounded-xl border border-slate-800 backdrop-blur gap-4">
            <h1 className="text-xl font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
                <Trophy className="w-6 h-6 text-yellow-500" />
                Grandmaster Vision
            </h1>
            
            {/* Turn Indicator */}
            <div className={`px-4 py-1.5 rounded-full font-bold text-sm flex items-center gap-2 transition-colors duration-300 ${game.turn() === 'w' ? 'bg-slate-200 text-slate-900 shadow-[0_0_15px_rgba(255,255,255,0.3)]' : 'bg-slate-900 text-slate-100 border border-slate-600 shadow-[0_0_15px_rgba(0,0,0,0.5)]'}`}>
                <div className={`w-3 h-3 rounded-full ${game.turn() === 'w' ? 'bg-white border border-slate-400' : 'bg-black border border-slate-600'}`} />
                {game.turn() === 'w' ? "White's Turn" : "Black's Turn"}
            </div>

            <div className="flex gap-2">
                 <button 
                    onClick={toggleAnalysisMode}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border ${analysisMode === AnalysisMode.DEEP ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'}`}
                 >
                    {analysisMode === AnalysisMode.DEEP ? <Layers className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                    {analysisMode === AnalysisMode.DEEP ? 'Deep Analysis (30)' : 'Fast Analysis (15)'}
                 </button>
                 <button 
                    onClick={resetGame}
                    className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
                    title="Reset Board"
                 >
                    <RefreshCw className="w-5 h-5" />
                 </button>
            </div>
        </div>

        {/* Board Container */}
        <div className="w-full max-w-[600px] md:max-w-[70vh]">
            <ChessBoardWrapper 
                game={previewGame || game} 
                onPieceDrop={makeMove}
                orientation={orientation}
                bestLines={analysis.lines}
                isPreviewing={!!previewGame}
            />
        </div>

        {/* Status / Instructions */}
        <div className="text-center text-slate-500 text-sm">
            {previewGame ? (
                <span className="text-indigo-400 font-semibold flex items-center justify-center gap-2">
                   <PlayCircle className="w-4 h-4" />
                   Simulation Mode Active. Move pieces to explore variation.
                   <button onClick={() => { setPreviewGame(null); setPreviewLineId(null); }} className="underline hover:text-indigo-300 ml-2">
                      Exit Preview
                   </button>
                </span>
            ) : (
                <span>Interact with the board to update analysis. Click analysis lines to preview.</span>
            )}
        </div>
      </div>

      {/* Right Column: Analysis Panel */}
      <div className="w-full md:w-[400px] flex-shrink-0 h-[40vh] md:h-auto">
        <AnalysisPanel 
            analysis={analysis} 
            onPreviewLine={handlePreviewLine}
            previewingLineId={previewLineId}
            game={game}
        />
      </div>

    </div>
  );
};

export default App;