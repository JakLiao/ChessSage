import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Chess, Move } from 'chess.js';
import { Settings, RefreshCw, Zap, Layers, Trophy, PlayCircle, Undo2 } from 'lucide-react';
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

  // Helper to clear simulation timer
  const clearSimulation = useCallback(() => {
    if (simulationTimerRef.current) {
      clearTimeout(simulationTimerRef.current);
      simulationTimerRef.current = null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => clearSimulation();
  }, [clearSimulation]);

  // Initialize Stockfish Listener
  useEffect(() => {
    stockfishService.setCallback((lines) => {
      setAnalysis(prev => ({
        ...prev,
        lines,
        depth: lines.length > 0 ? lines[0].depth : prev.depth,
        isAnalyzing: lines.length > 0 && lines[0].depth < analysisMode 
      }));
    });
  }, [analysisMode]);

  // Trigger Analysis on Move
  useEffect(() => {
    setAnalysis({ lines: [], insights: {}, isAnalyzing: true, depth: 0 });
    
    // If we are NOT in preview mode, ensure we clear any lingering preview state
    if (!previewGame) {
        setPreviewLineId(null);
        clearSimulation();
    }

    stockfishService.analyze(game.fen(), analysisMode);
  }, [game, analysisMode, previewGame, clearSimulation]); 


  // Trigger Gemini when analysis stabilizes
  useEffect(() => {
    if (analysis.lines.length > 0 && Object.keys(analysis.insights).length === 0 && analysis.depth >= 10) {
       const fetchInsights = async () => {
          const insights = await getStrategicInsights(game.fen(), analysis.lines, game.turn());
          setAnalysis(prev => ({ ...prev, insights }));
       };
       fetchInsights();
    }
  }, [analysis.lines, analysis.depth, game]);


  const makeMove = useCallback(({ sourceSquare, targetSquare }: { sourceSquare: string; targetSquare: string | null }) => {
    console.log('[makeMove] Triggered with:', { sourceSquare, targetSquare });
    
    // Check if we have a valid target square
    if (!targetSquare) {
      console.warn('[makeMove] targetSquare is null, move cancelled.');
      return false;
    }

    if (previewGame) {
      console.log('[makeMove] Mode: Simulation');
      // Manual interaction in simulation mode stops the auto-play
      clearSimulation();

      try {
        const gameCopy = new Chess(previewGame.fen());
        const move = gameCopy.move({
          from: sourceSquare,
          to: targetSquare,
          promotion: 'q',
        });
        
        if (move) {
          console.log('[makeMove] Simulation move success:', move.san);
          setPreviewGame(gameCopy);
          return true;
        } else {
          console.warn('[makeMove] Invalid simulation move attempted.');
        }
      } catch (e) {
        console.error('[makeMove] Simulation move error:', e);
        return false;
      }
      return false;
    }

    // Normal Game Mode
    console.log('[makeMove] Mode: Normal');
    try {
      const gameCopy = new Chess(game.fen());
      const move = gameCopy.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: 'q',
      });
      
      if (move) {
        console.log('[makeMove] Normal move success:', move.san);
        setGame(gameCopy);
        return true;
      } else {
        console.warn('[makeMove] Invalid normal move attempted.');
      }
    } catch (e) {
      console.error('[makeMove] Normal move error:', e);
      return false;
    }
    return false;
  }, [game, previewGame, clearSimulation]);

  const undoMove = useCallback(() => {
    if (previewGame) {
      clearSimulation();
      const gameCopy = new Chess(previewGame.fen());
      gameCopy.undo();
      setPreviewGame(gameCopy);
      return;
    }

    const gameCopy = new Chess(game.fen());
    gameCopy.undo();
    setGame(gameCopy);
  }, [game, previewGame, clearSimulation]);

  const handlePreviewLine = (line: EngineLine) => {
    // Toggle off if clicking the same line
    if (previewLineId === line.id) {
        setPreviewLineId(null);
        setPreviewGame(null);
        clearSimulation();
        return;
    }

    // Prepare new simulation
    clearSimulation();
    setPreviewLineId(line.id);
    
    const startFen = game.fen();
    const simGame = new Chess(startFen);
    setPreviewGame(new Chess(simGame.fen()));
    
    let moveIndex = 0;
    
    const playNextMove = () => {
        // Exit condition: no more moves or simulation mode was changed/cancelled
        if (moveIndex >= line.pv.length || moveIndex >= 6) return;

        const moveUCI = line.pv[moveIndex];
        const from = moveUCI.substring(0, 2);
        const to = moveUCI.substring(2, 4);
        
        try {
            simGame.move({ from, to, promotion: 'q' });
            setPreviewGame(new Chess(simGame.fen()));
            moveIndex++;
            // Schedule next move only if we are still previewing this specific line
            simulationTimerRef.current = setTimeout(playNextMove, 800);
        } catch (e) {
            console.error("Invalid preview move in sequence", moveUCI);
            clearSimulation();
        }
    };

    playNextMove();
  };

  const toggleAnalysisMode = () => {
    setAnalysisMode(prev => prev === AnalysisMode.FAST ? AnalysisMode.DEEP : AnalysisMode.FAST);
  };

  const resetGame = () => {
    clearSimulation();
    setGame(new Chess());
    setPreviewGame(null);
    setPreviewLineId(null);
  };

  const exitPreview = () => {
    clearSimulation();
    setPreviewGame(null);
    setPreviewLineId(null);
  };

  const canUndo = previewGame ? previewGame.history().length > 0 : game.history().length > 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex flex-col md:flex-row p-4 gap-4 overflow-hidden">
      
      {/* Left Column: Board & Controls */}
      <div className="flex-1 flex flex-col items-center justify-center max-w-3xl mx-auto w-full gap-6">
        
        {/* Header */}
        <div className="w-full flex flex-col md:flex-row justify-between items-center bg-slate-900/50 p-4 rounded-xl border border-slate-800 backdrop-blur gap-4">
            <div className="flex flex-col">
                <h1 className="text-xl font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent flex items-center gap-2">
                    <Trophy className="w-6 h-6 text-yellow-500" />
                    Grandmaster Vision
                </h1>
                <span className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold ml-8">Powered by Gemini & Stockfish</span>
            </div>
            
            {/* Turn Indicator */}
            <div className={`px-4 py-1.5 rounded-full font-bold text-sm flex items-center gap-2 transition-all duration-300 border ${game.turn() === 'w' ? 'bg-slate-100 text-slate-900 border-white shadow-[0_0_15px_rgba(255,255,255,0.2)]' : 'bg-slate-900 text-slate-100 border-slate-700 shadow-[0_0_15px_rgba(0,0,0,0.5)]'}`}>
                <div className={`w-2.5 h-2.5 rounded-full ring-2 ring-offset-2 ring-offset-transparent ${game.turn() === 'w' ? 'bg-white ring-slate-300' : 'bg-black ring-slate-800'}`} />
                {game.turn() === 'w' ? "White to Move" : "Black to Move"}
            </div>

            <div className="flex gap-2">
                 <button 
                    onClick={toggleAnalysisMode}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all border ${analysisMode === AnalysisMode.DEEP ? 'bg-indigo-600 border-indigo-400 text-white shadow-lg shadow-indigo-500/20' : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white hover:border-slate-500'}`}
                 >
                    {analysisMode === AnalysisMode.DEEP ? <Layers className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                    {analysisMode === AnalysisMode.DEEP ? 'Engine: Deep' : 'Engine: Fast'}
                 </button>
                 <button 
                    onClick={undoMove}
                    disabled={!canUndo}
                    className="p-2 bg-slate-800/50 border border-slate-700 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-all group disabled:opacity-30 disabled:cursor-not-allowed"
                    title="Undo Move"
                 >
                    <Undo2 className="w-5 h-5 group-active:-rotate-45 transition-transform" />
                 </button>
                 <button 
                    onClick={resetGame}
                    className="p-2 bg-slate-800/50 border border-slate-700 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-all group"
                    title="Reset Board"
                 >
                    <RefreshCw className="w-5 h-5 group-active:rotate-180 transition-transform duration-500" />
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
        <div className="text-center text-slate-500 text-sm h-6">
            {previewGame ? (
                <span className="text-indigo-400 font-semibold flex items-center justify-center gap-2 animate-in fade-in slide-in-from-bottom-2">
                   <PlayCircle className="w-4 h-4 animate-pulse" />
                   Simulation Active: Explore freely or 
                   <button onClick={exitPreview} className="bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded border border-indigo-500/30 transition-colors ml-1">
                      Exit Preview
                   </button>
                </span>
            ) : (
                <span className="opacity-70">Drag pieces to play. Click engine lines on the right for strategic simulation.</span>
            )}
        </div>
      </div>

      {/* Right Column: Analysis Panel */}
      <div className="w-full md:w-[420px] flex-shrink-0 h-[45vh] md:h-auto overflow-hidden">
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