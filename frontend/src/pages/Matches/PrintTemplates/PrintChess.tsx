import React from 'react';
import { PrintHeaderInfo, PrintSignatures, PrintObservations, EditableSpan } from './PrintBase';

export const PrintChess = ({ match, rosters, events }: { match: any; rosters: any; events: any[] }) => {
    const details = match.match_details || {};
    const chess = details.chess || {};
    const moves: any[] = chess.moves || [];

    const whiteName = match.home_team?.name || 'Jogador de Brancas';
    const blackName = match.away_team?.name || 'Jogador de Negras';

    // Pair moves into 2 columns if needed or standard table
    return (
        <div className="w-full text-black">
            <PrintHeaderInfo match={match} />

            {/* Chess Scoresheet Banner */}
            <div className="bg-gray-100 p-2 border border-black mb-3 text-center">
                <span className="font-black text-sm uppercase tracking-wider block">
                    PLANILHA OFICIAL DE PARTIDA DE XADREZ (FIDE / CBX)
                </span>
                <span className="text-xs text-gray-700">
                    {chess.board_number || 'Mesa 1'} • {chess.round_number || 'Rodada Oficial'} • Ritmo: {chess.time_control || 'Rápido'}
                </span>
            </div>

            {/* Players & Result */}
            <table className="w-full text-sm border-collapse border border-black mb-4 text-center">
                <thead>
                    <tr className="bg-gray-200">
                        <th className="border border-black p-2 w-[45%] text-left">♔ Brancas</th>
                        <th className="border border-black p-2 w-[10%]">Resultado</th>
                        <th className="border border-black p-2 w-[45%] text-right">♚ Negras</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td className="border border-black p-3 text-left">
                            <span className="font-black text-base block">{whiteName}</span>
                            <span className="text-xs text-gray-600 block">
                                {rosters?.home?.[0]?.name ? `Nome: ${rosters.home[0].name}` : ''}
                            </span>
                        </td>
                        <td className="border border-black p-3 font-mono font-black text-2xl bg-gray-50">
                            {chess.result || (match.home_score !== null ? `${match.home_score / 10} - ${match.away_score / 10}` : '1 - 0')}
                        </td>
                        <td className="border border-black p-3 text-right">
                            <span className="font-black text-base block">{blackName}</span>
                            <span className="text-xs text-gray-600 block">
                                {rosters?.away?.[0]?.name ? `Nome: ${rosters.away[0].name}` : ''}
                            </span>
                        </td>
                    </tr>
                </tbody>
            </table>

            {/* Desfecho */}
            <div className="border border-black p-2 mb-4 bg-gray-50 text-xs flex justify-between">
                <div>
                    <b>Forma de Desfecho:</b> <EditableSpan text={chess.decision_method || 'Xeque-mate'} />
                </div>
                <div>
                    <b>Lances Totais:</b> {moves.length}
                </div>
            </div>

            {/* Algebraic Notation Scoresheet (2-Column Grid) */}
            <div className="mb-4">
                <span className="font-bold text-xs uppercase block mb-1">Planilha de Lances (Notação Algébrica):</span>
                <div className="grid grid-cols-2 gap-2">
                    {/* First Half Moves */}
                    <table className="w-full text-xs border-collapse border border-black">
                        <thead>
                            <tr className="bg-gray-100">
                                <th className="border border-black p-1 w-8 text-center">#</th>
                                <th className="border border-black p-1 text-left">Brancas</th>
                                <th className="border border-black p-1 text-left">Negras</th>
                            </tr>
                        </thead>
                        <tbody>
                            {moves.slice(0, Math.ceil(moves.length / 2) || 15).map((m: any, i: number) => (
                                <tr key={i} className="border-b border-gray-300">
                                    <td className="border border-black p-1 text-center font-bold font-mono">{m.moveNumber || i + 1}.</td>
                                    <td className="border border-black p-1 font-mono font-bold">{m.white || ''}</td>
                                    <td className="border border-black p-1 font-mono font-bold">{m.black || ''}</td>
                                </tr>
                            ))}
                            {moves.length === 0 && (
                                Array.from({ length: 15 }).map((_, i) => (
                                    <tr key={i} className="border-b border-gray-300 h-6">
                                        <td className="border border-black p-1 text-center font-mono">{i + 1}.</td>
                                        <td className="border border-black p-1"></td>
                                        <td className="border border-black p-1"></td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>

                    {/* Second Half Moves */}
                    <table className="w-full text-xs border-collapse border border-black">
                        <thead>
                            <tr className="bg-gray-100">
                                <th className="border border-black p-1 w-8 text-center">#</th>
                                <th className="border border-black p-1 text-left">Brancas</th>
                                <th className="border border-black p-1 text-left">Negras</th>
                            </tr>
                        </thead>
                        <tbody>
                            {moves.slice(Math.ceil(moves.length / 2) || 15, moves.length || 30).map((m: any, i: number) => (
                                <tr key={i} className="border-b border-gray-300">
                                    <td className="border border-black p-1 text-center font-bold font-mono">{m.moveNumber}.</td>
                                    <td className="border border-black p-1 font-mono font-bold">{m.white || ''}</td>
                                    <td className="border border-black p-1 font-mono font-bold">{m.black || ''}</td>
                                </tr>
                            ))}
                            {moves.length === 0 && (
                                Array.from({ length: 15 }).map((_, i) => (
                                    <tr key={i} className="border-b border-gray-300 h-6">
                                        <td className="border border-black p-1 text-center font-mono">{i + 16}.</td>
                                        <td className="border border-black p-1"></td>
                                        <td className="border border-black p-1"></td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="mt-4 border border-black p-2 h-20 text-xs">
                <b>Relatório e Visto do Árbitro FIDE / CBX:</b>
                <div contentEditable className="w-full h-full outline-none mt-1">
                    {chess.arbiter_notes || ''}
                </div>
            </div>

            {/* Signatures */}
            <div className="mt-8 pt-4 border-t border-black break-inside-avoid">
                <div className="grid grid-cols-3 gap-8 text-center text-xs">
                    <div className="flex flex-col gap-1 items-center">
                        <div className="w-full border-b border-black h-8"></div>
                        <span>Árbitro da Rodada / Setor</span>
                    </div>
                    <div className="flex flex-col gap-1 items-center">
                        <div className="w-full border-b border-black h-8"></div>
                        <span>Assinatura (Brancas: {whiteName})</span>
                    </div>
                    <div className="flex flex-col gap-1 items-center">
                        <div className="w-full border-b border-black h-8"></div>
                        <span>Assinatura (Negras: {blackName})</span>
                    </div>
                </div>
            </div>
        </div>
    );
};
