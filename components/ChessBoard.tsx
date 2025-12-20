import React, { useMemo } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { EngineLine } from '../types';

interface ChessBoardWrapperProps {
  game: Chess;
  onPieceDrop: (args: { sourceSquare: string; targetSquare: string | null; piece?: string }) => boolean;
  orientation: 'white' | 'black';
  bestLines: EngineLine[];
  isPreviewing: boolean;
}

const ChessBoardWrapper: React.FC<ChessBoardWrapperProps> = ({ 
  game, 
  onPieceDrop, 
  orientation, 
  bestLines,
  isPreviewing
}) => {
  
  // Custom Arrows logic
  const customArrows = useMemo(() => {
    if (isPreviewing) return []; // Don't show engine arrows during simulation preview

    // Map top 3 lines to specific colors
    // Line 1: Green (Best)
    // Line 2: Blue (Alternative)
    // Line 3: Yellow (Trap/Risk)
    const colors = [['#22c55e', '#166534'], ['#3b82f6', '#1e40af'], ['#eab308', '#854d0e']];
    
    return bestLines.slice(0, 3).map((line, index) => {
      // Critical Safety Check: Ensure PV exists and has at least one move string
      if (!line.pv || line.pv.length === 0 || !line.pv[0]) return null;
      
      const move = line.pv[0]; // UCI format e.g. "e2e4"
      
      // Double check move string format to avoid substring crashes
      if (typeof move !== 'string' || move.length < 4) return null;

      const from = move.substring(0, 2);
      const to = move.substring(2, 4);
      
      return [from, to, colors[index][0]]; // Return [from, to, color]
    }).filter(Boolean) as [string, string, string][];

  }, [bestLines, isPreviewing]);

  // Cast Chessboard to any to avoid type errors with 'position' prop
  // which might be missing in the environment's type definition.
  const ChessboardAny = Chessboard as any;

  return (
    <div className={`relative w-full aspect-square shadow-2xl rounded-sm overflow-hidden ${isPreviewing ? 'ring-4 ring-indigo-500/50' : ''}`}>
      <ChessboardAny 
        position={game.fen()} 
        onPieceDrop={(sourceSquare: string, targetSquare: string, piece: string) => {
            console.log('[ChessBoardWrapper] react-chessboard onPieceDrop event:', { sourceSquare, targetSquare, piece });
            // Adapting to object structure expected by the fixed makeMove in App.tsx
            const result = onPieceDrop({ sourceSquare, targetSquare, piece });
            console.log('[ChessBoardWrapper] Move validation result:', result);
            return result;
        }}
        boardOrientation={orientation}
        customArrows={customArrows}
        customDarkSquareStyle={{ backgroundColor: '#334155' }}
        customLightSquareStyle={{ backgroundColor: '#94a3b8' }}
        animationDuration={200}
      />
      {isPreviewing && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-indigo-600/90 text-white px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider backdrop-blur-sm z-10 pointer-events-none">
              Simulation Mode
          </div>
      )}
    </div>
  );
};

export default ChessBoardWrapper;