import { GoogleGenAI, Type } from "@google/genai";
import { EngineLine, StrategicInsight } from "../types";

// Initialize Gemini Client
// The API key must be obtained exclusively from the environment variable process.env.API_KEY.
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const getStrategicInsights = async (
  fen: string,
  lines: EngineLine[],
  turnColor: 'w' | 'b'
): Promise<Record<number, StrategicInsight>> => {
  
  // Construct a prompt for Gemini
  const movesDescription = lines.map(line => {
    return `Line ${line.id}: Moves [${line.pv.slice(0, 3).join(', ')}], Score: ${line.score/100}`;
  }).join('\n');

  const prompt = `
    You are a Grandmaster Chess Analyst.
    Current Position FEN: ${fen}
    Side to move: ${turnColor === 'w' ? 'White' : 'Black'}

    Here are the top 3 engine lines:
    ${movesDescription}

    For EACH line, provide a strictly structured analysis.
    1. A short title (max 4 words, e.g., "Control Center", "Aggressive Sacrifice").
    2. A brief description (max 12 words) explaining the strategic consequence.
    3. classify the risk: "safe" (solid advantage), "risk" (complex/unclear), "trap" (tactical danger/hope chess).

    Return JSON format only.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            insights: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  lineId: { type: Type.INTEGER },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  riskLevel: { type: Type.STRING, enum: ["safe", "risk", "trap"] }
                }
              }
            }
          }
        }
      }
    });

    const result = JSON.parse(response.text);
    const map: Record<number, StrategicInsight> = {};
    if (result.insights) {
      result.insights.forEach((insight: any) => {
        map[insight.lineId] = insight;
      });
    }
    return map;

  } catch (error) {
    console.error("Gemini Analysis Failed", error);
    return {};
  }
};