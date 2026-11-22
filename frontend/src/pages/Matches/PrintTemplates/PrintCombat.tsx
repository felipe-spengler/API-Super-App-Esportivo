import React from 'react';
import { PrintHeaderInfo, PrintSignatures, PrintObservations, EditableSpan } from './PrintBase';

export const PrintCombat = ({ match, rosters, events }: { match: any; rosters: any; events: any[] }) => {
    const sportName = match.championship?.sport?.name || 'Luta / Combate';
    const sportSlug = match.championship?.sport?.slug || '';
    const details = match.match_details || {};
    const bjj = details.bjj || {};
    const judo = details.judo || {};
    const karate = details.karate || {};
    const boxe = details.boxe || {};
    const muaythai = details.muaythai || {};

    const homeName = match.home_team?.name || 'Canto 1 / Atleta 1';
    const awayName = match.away_team?.name || 'Canto 2 / Atleta 2';

    return (
        <div className="w-full text-black">
            <PrintHeaderInfo match={match} />

            {/* Combat Header / Title */}
            <div className="bg-gray-100 p-2 border border-black mb-3 text-center">
                <span className="font-black text-sm uppercase tracking-wider block">
                    SÚMULA OFICIAL DE COMBATE — {sportName.toUpperCase()}
                </span>
                <span className="text-xs text-gray-700">
                    {details.belt || details.categoryName || details.boxe?.totalRounds ? `${details.boxe?.totalRounds} Rounds` : ''}
                </span>
            </div>

            {/* Fighters & Final Score */}
            <table className="w-full text-sm border-collapse border border-black mb-4 text-center">
                <thead>
                    <tr className="bg-gray-200">
                        <th className="border border-black p-2 w-[45%] text-left">Canto / Atleta 1</th>
                        <th className="border border-black p-2 w-[10%]">Placar Final</th>
                        <th className="border border-black p-2 w-[45%] text-right">Canto / Atleta 2</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td className="border border-black p-3 text-left">
                            <span className="font-black text-base block">{homeName}</span>
                            <span className="text-xs text-gray-600 block">
                                {rosters?.home?.[0]?.name ? `Atleta: ${rosters.home[0].name}` : ''}
                            </span>
                        </td>
                        <td className="border border-black p-3 font-mono font-black text-xl bg-gray-50">
                            {match.home_score ?? 0} x {match.away_score ?? 0}
                        </td>
                        <td className="border border-black p-3 text-right">
                            <span className="font-black text-base block">{awayName}</span>
                            <span className="text-xs text-gray-600 block">
                                {rosters?.away?.[0]?.name ? `Atleta: ${rosters.away[0].name}` : ''}
                            </span>
                        </td>
                    </tr>
                </tbody>
            </table>

            {/* Decision / Victory Method */}
            <div className="border border-black p-2 mb-4 bg-gray-50 text-xs">
                <b>Decisão Oficial / Método de Vitória:</b>{' '}
                <EditableSpan
                    text={
                        details.finish_reason ||
                        judo.finish_reason ||
                        karate.finish_reason ||
                        boxe.finish_reason ||
                        muaythai.finish_reason ||
                        'Decisão por Pontos'
                    }
                />
            </div>

            {/* Rounds / Points Breakdown (if Boxing or Muay Thai) */}
            {(boxe.roundScores || muaythai.roundScores) && (
                <div className="mb-4">
                    <span className="font-bold text-xs uppercase block mb-1">Papeleta dos Juízes Round a Round:</span>
                    <table className="w-full text-xs border-collapse border border-black text-center">
                        <thead>
                            <tr className="bg-gray-100">
                                <th className="border border-black p-1">Round</th>
                                <th className="border border-black p-1">Juiz 1 ({homeName} x {awayName})</th>
                                <th className="border border-black p-1">Juiz 2 ({homeName} x {awayName})</th>
                                <th className="border border-black p-1">Juiz 3 ({homeName} x {awayName})</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(boxe.roundScores || muaythai.roundScores).map((r: any) => (
                                <tr key={r.round}>
                                    <td className="border border-black p-1 font-bold">R{r.round}</td>
                                    <td className="border border-black p-1 font-mono">{r.judge1?.home} - {r.judge1?.away}</td>
                                    <td className="border border-black p-1 font-mono">{r.judge2?.home} - {r.judge2?.away}</td>
                                    <td className="border border-black p-1 font-mono">{r.judge3?.home} - {r.judge3?.away}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Events Timeline */}
            <div className="mb-4">
                <span className="font-bold text-xs uppercase block mb-1">Registro de Ações & Penalidades da Súmula:</span>
                <table className="w-full text-xs border-collapse border border-black">
                    <thead>
                        <tr className="bg-gray-100">
                            <th className="border border-black p-1 w-16 text-center">Tempo/R</th>
                            <th className="border border-black p-1 text-left">Atleta / Canto</th>
                            <th className="border border-black p-1 text-left">Ação / Golpe Registrado</th>
                            <th className="border border-black p-1 w-16 text-center">Valor</th>
                        </tr>
                    </thead>
                    <tbody>
                        {events.length === 0 ? (
                            <tr>
                                <td colSpan={4} className="border border-black p-3 text-center text-gray-500 italic">
                                    Nenhum evento registrado.
                                </td>
                            </tr>
                        ) : (
                            events.map((ev: any, idx: number) => {
                                const isHome = parseInt(ev.team_id) === match.home_team_id || ev.team === 'home';
                                return (
                                    <tr key={idx} className="border-b border-gray-300">
                                        <td className="border border-black p-1 text-center font-mono">{ev.minute || ev.time || '-'}</td>
                                        <td className="border border-black p-1 font-bold">{isHome ? homeName : awayName}</td>
                                        <td className="border border-black p-1">{ev.player_name || ev.type}</td>
                                        <td className="border border-black p-1 text-center font-mono">{ev.value ? `+${ev.value}` : '-'}</td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            <PrintObservations />
            <PrintSignatures match={match} />
        </div>
    );
};
