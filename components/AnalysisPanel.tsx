import React from 'react';
import { AnalysisState, EngineLine, StrategicInsight } from '../types';
import { BrainCircuit, PlayCircle, AlertTriangle, ShieldCheck, Zap } from 'lucide-react';
import { Chess } from 'chess.js';

interface AnalysisPanelProps {
  analysis: AnalysisState;
  onPreviewLine: (line: EngineLine) => void;
  previewingLineId: number | null;
  game: Chess;
}

const AnalysisPanel: React.FC<AnalysisPanelProps> = ({ analysis, onPreviewLine, previewingLineId, game }) => {
  
  const getScoreColor = (score: number) => {
    if (score > 100) return 'text-green-400'; // Significant advantage
    if (score < -100) return 'text-red-400';
    return 'text-slate-300'; // Drawish
  };

  const getBarWidth = (score: number) => {
    // Clamp score between -500 and 500 for bar visual
    const clamped = Math.max(-500, Math.min(500, score));
    // Normalize to 0-100% (where 50% is 0 score)
    return 50 + (clamped / 10); 
  };

  const getRiskIcon = (level?: 'safe' | 'risk' | 'trap') => {
    switch(level) {
      case 'safe': return <ShieldCheck className="w-4 h-4 text-green-500" />;
      case 'risk': return <Zap className="w-4 h-4 text-blue-400" />;
      case 'trap': return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      default: return <BrainCircuit className="w-4 h-4 text-slate-500" />;
    }
  };

  const getBorderColor = (index: number) => {
    switch (index) {
        case 0: return 'border-l-4 border-l-green-500';
        case 1: return 'border-l-4 border-l-blue-500';
        case 2: return 'border-l-4 border-l-yellow-500';
        default: return 'border-l-4 border-l-slate-500';
    }
  };

  // Helper to get formatted move (SAN) and absolute score description
  const getMoveDetails = (line: EngineLine) => {
    if (!line.pv || line.pv.length === 0) return { san: '...', evalText: 'Computing...' };

    // Calculate SAN for the first move
    let san = line.pv[0];
    try {
        const tempGame = new Chess(game.fen());
        const from = line.pv[0].substring(0, 2);
        const to = line.pv[0].substring(2, 4);
        const move = tempGame.move({ from, to, promotion: 'q' });
        if (move) san = move.san;
    } catch(e) {
        // Fallback to UCI if calculation fails (rare)
    }

    // Calculate Absolute Score Description
    // Engine score is relative to side to move.
    // If turn is White, score > 0 is White Adv.
    // If turn is Black, score > 0 is Black Adv.
    const isMate = line.mate !== undefined;
    const currentTurn = game.turn();
    
    // Determine who has the advantage based on relative score
    // If relative score > 0, the current player has advantage
    // If relative score < 0, the opponent has advantage
    const isAdvantageCurrent = line.score > 0;
    const winningSide = isAdvantageCurrent ? (currentTurn === 'w' ? 'White' : 'Black') : (currentTurn === 'w' ? 'Black' : 'White');
    
    const absScore = Math.abs(line.score / 100).toFixed(2);
    
    let evalText = "";
    if (isMate) {
        evalText = `Mate in ${Math.abs(line.mate!)} (${line.mate! > 0 ? winningSide : (winningSide === 'White' ? 'Black' : 'White')})`;
    } else {
        if (Math.abs(line.score) < 30) {
            evalText = "Equal Position";
        } else {
            evalText = `${winningSide} +${absScore}`;
        }
    }

    return { san, evalText };
  };

  if (analysis.lines.length === 0) {
    return (
      <div className="bg-slate-900/50 backdrop-blur-md rounded-xl p-6 border border-slate-700 h-full flex flex-col items-center justify-center text-slate-500">
        <BrainCircuit className="w-12 h-12 mb-4 opacity-50 animate-pulse" />
        <p>Waiting for engine...</p>
      </div>
    );
  }

  return (
    <div className="bg-slate-900/80 backdrop-blur-xl rounded-xl border border-slate-700 overflow-hidden flex flex-col h-full shadow-2xl">
      <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-slate-900/50">
        <h2 className="font-semibold text-slate-100 flex items-center gap-2">
          <BrainCircuit className="w-5 h-5 text-indigo-400" />
          Depth: <span className="text-indigo-400 font-mono">{analysis.depth}</span>
        </h2>
        {analysis.isAnalyzing && (
            <div className="flex items-center gap-2 text-xs text-indigo-300 animate-pulse">
                Analyzing...
            </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {analysis.lines.map((line, index) => {
          const insight = analysis.insights[line.id];
          const isPreviewing = previewingLineId === line.id;
          const { san, evalText } = getMoveDetails(line);

          return (
            <div 
              key={line.id}
              onClick={() => onPreviewLine(line)}
              className={`
                group relative bg-slate-800/50 rounded-lg p-3 cursor-pointer transition-all duration-300
                hover:bg-slate-800 border border-transparent hover:border-slate-600
                ${getBorderColor(index)}
                ${isPreviewing ? 'ring-2 ring-indigo-500 bg-slate-800' : ''}
              `}
            >
              {/* Header: Move & Score */}
              <div className="flex justify-between items-center mb-3">
                 <div className="flex items-center gap-2">
                    <span className="bg-slate-700 text-slate-200 px-2 py-0.5 rounded text-sm font-bold font-mono">
                        {san}
                    </span>
                    <span className="text-xs text-slate-400 uppercase tracking-wide">
                        {evalText}
                    </span>
                 </div>
                 
                 <div className="font-mono text-lg font-bold">
                   <span className={getScoreColor(line.score)}>
                     {line.mate ? `M${Math.abs(line.mate)}` : (line.score / 100).toFixed(2)}
                   </span>
                 </div>
              </div>

              {/* Visual Score Bar */}
              <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden mb-3">
                  <div 
                      className={`h-full transition-all duration-1000 ${line.score > 0 ? 'bg-gradient-to-r from-green-400 to-green-600' : 'bg-gradient-to-r from-red-400 to-red-600'}`}
                      // Visual representation: 50% is 0. 
                      // If score is 0, width 50%.
                      // If score is +500 (White winning big), width 100%.
                      // If score is -500 (Black winning big), width 0%.
                      // BUT, engine score is relative.
                      // Let's visualize "Good for current player" as Green/Right, "Bad" as Red/Left.
                      style={{ width: `${getBarWidth(line.score)}%` }} 
                  />
              </div>

              {/* Gemini Insight */}
              <div className="mb-2">
                 {insight ? (
                    <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                            {getRiskIcon(insight.riskLevel)}
                            <span className="font-bold text-slate-200 text-sm">{insight.title}</span>
                        </div>
                        <p className="text-xs text-slate-400 pl-6 leading-relaxed">
                            {insight.description}
                        </p>
                    </div>
                 ) : (
                    <div className="h-10 flex items-center pl-6">
                        <div className="h-2 w-3/4 bg-slate-700 rounded animate-pulse"></div>
                    </div>
                 )}
              </div>
              
              {/* Preview Action */}
              <div className={`
                flex items-center gap-2 text-xs font-mono text-indigo-400 mt-2
                opacity-0 group-hover:opacity-100 transition-opacity
              `}>
                <PlayCircle className="w-3 h-3" />
                <span>Simulate Consequence</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AnalysisPanel;