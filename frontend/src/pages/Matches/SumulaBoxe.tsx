import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft, Award, Clock, AlertOctagon, RefreshCw, Undo2,
    ShieldAlert, Swords, Flag, Settings, Play, Pause, ChevronRight, CheckCircle2
} from 'lucide-react';
import api from '../../services/api';
import { useOfflineResilience } from '../../hooks/useOfflineResilience';

interface RoundScore {
    round: number;
    home: number; // 10, 9, 8, 7
    away: number; // 10, 9, 8, 7
    judge1: { home: number; away: number };
    judge2: { home: number; away: number };
    judge3: { home: number; away: number };
}

export function SumulaBoxe() {
    const { id } = useParams();
    const navigate = useNavigate();

    // Loading & Match Data
    const [loading, setLoading] = useState(true);
    const [matchData, setMatchData] = useState<any>(null);
    const [serverTimerLoaded, setServerTimerLoaded] = useState(false);

    // Boxe Match Configuration (Amador 3 rounds / Profissional 4, 6, 8, 10, 12 rounds)
    const [totalRounds, setTotalRounds] = useState(10);
    const [roundDuration, setRoundDuration] = useState(180); // 3 min = 180s (ou 120s)
    const [restDuration, setRestDuration] = useState(60); // 1 min interval

    // Match Execution State
    const [currentRound, setCurrentRound] = useState(1);
    const [isRestPeriod, setIsRestPeriod] = useState(false);
    const [time, setTime] = useState(180);
    const [isRunning, setIsRunning] = useState(false);
    const [finished, setFinished] = useState(false);
    const [showSettings, setShowSettings] = useState(false);

    // Knockdown 10-Second Official Counter
    const [knockdownActive, setKnockdownActive] = useState(false);
    const [knockdownTeam, setKnockdownTeam] = useState<'home' | 'away' | null>(null);
    const [knockdownCount, setKnockdownCount] = useState(0);
    const [roundKnockdowns, setRoundKnockdowns] = useState({ home: 0, away: 0 });

    // Deductions & Warnings
    const [pointDeductions, setPointDeductions] = useState({ home: 0, away: 0 });
    const [warnings, setWarnings] = useState({ home: 0, away: 0 });

    // Round-by-Round Official Scorecards (10-Point Must System)
    const [roundScores, setRoundScores] = useState<RoundScore[]>([]);
    const [events, setEvents] = useState<any[]>([]);

    // Modals
    const [showFinishModal, setShowFinishModal] = useState(false);
    const [finishReason, setFinishReason] = useState('Decisão Unânime (UD)');
    const [showScoreModal, setShowScoreModal] = useState(false);
    const [editingJudgeScores, setEditingJudgeScores] = useState({
        j1: { home: 10, away: 9 },
        j2: { home: 10, away: 9 },
        j3: { home: 10, away: 9 }
    });

    // Resilience Shield
    const { isOnline, pendingCount, addToQueue, registerSystemEvent } = useOfflineResilience(id, 'Boxe', async (action, data) => {
        let url = '';
        switch (action) {
            case 'event': url = `/admin/matches/${id}/events`; break;
            case 'finish': url = `/admin/matches/${id}/finish`; break;
            case 'patch_match': url = `/admin/matches/${id}`; return await api.patch(url, data);
        }
        if (url) return await api.post(url, data);
    });

    const stateRef = useRef({ time, isRunning, currentRound, isRestPeriod, roundScores, finished, matchData });
    useEffect(() => {
        stateRef.current = { time, isRunning, currentRound, isRestPeriod, roundScores, finished, matchData };
    }, [time, isRunning, currentRound, isRestPeriod, roundScores, finished, matchData]);

    const playBeep = (freq = 600, duration = 0.3) => {
        try {
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, ctx.currentTime);
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + duration);
        } catch (e) {
            console.error(e);
        }
    };

    const triggerHaptic = (ms = 40) => {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(ms);
        }
    };

    const fetchMatchDetails = async (isInitial = false) => {
        try {
            if (isInitial) setLoading(true);
            const response = await api.get(`/admin/matches/${id}/full-details`);
            const data = response.data;
            if (data.match) {
                if (isInitial) {
                    setMatchData({
                        ...data.match,
                        scoreHome: parseInt(data.match.home_score || 0),
                        scoreAway: parseInt(data.match.away_score || 0)
                    });
                    if (data.match.match_details?.sync_timer && !serverTimerLoaded) {
                        const st = data.match.match_details.sync_timer;
                        setTime(st.time !== undefined ? st.time : 180);
                        setIsRunning(st.isRunning || false);
                        setCurrentRound(st.currentRound || 1);
                        setIsRestPeriod(st.isRestPeriod || false);
                        if (st.totalRounds) setTotalRounds(st.totalRounds);
                        if (st.roundDuration) setRoundDuration(st.roundDuration);
                        setServerTimerLoaded(true);
                    }
                    if (data.match.match_details?.boxe?.roundScores) {
                        setRoundScores(data.match.match_details.boxe.roundScores);
                    }

                    const history = (data.details?.events || []).map((e: any) => ({
                        id: e.id,
                        type: e.type,
                        team: parseInt(e.team_id) === data.match.home_team_id ? 'home' : 'away',
                        time: e.minute,
                        player_name: e.player_name || e.type,
                        value: e.value || 0,
                        metadata: e.metadata || {}
                    }));
                    setEvents(history);
                }
            }
        } catch (e) {
            console.error(e);
        } finally {
            if (isInitial) setLoading(false);
        }
    };

    useEffect(() => {
        if (!id) return;
        fetchMatchDetails(true);
        const interval = setInterval(() => fetchMatchDetails(), 3000);
        return () => clearInterval(interval);
    }, [id]);

    // Round Timer & Rest Interval
    useEffect(() => {
        let interval: any = null;
        if (isRunning && !finished) {
            interval = setInterval(() => {
                setTime(t => {
                    if (t <= 1) {
                        playBeep(800, 1.0); // Bell sound
                        if (!isRestPeriod) {
                            // Round finished! Switch to Rest Period and prompt score card
                            setIsRestPeriod(true);
                            setShowScoreModal(true);
                            return restDuration;
                        } else {
                            // Rest finished! Advance to next round if available
                            if (currentRound < totalRounds) {
                                setCurrentRound(r => r + 1);
                                setIsRestPeriod(false);
                                setRoundKnockdowns({ home: 0, away: 0 });
                                return roundDuration;
                            } else {
                                setIsRunning(false);
                                setFinished(true);
                                return 0;
                            }
                        }
                    }
                    return t - 1;
                });
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [isRunning, finished, isRestPeriod, currentRound, totalRounds, roundDuration, restDuration]);

    // Knockdown 10-Second Counter Interval
    useEffect(() => {
        let interval: any = null;
        if (knockdownActive && !finished && knockdownTeam) {
            interval = setInterval(() => {
                setKnockdownCount(c => {
                    const next = c + 1;
                    playBeep(450, 0.2); // Beep at each count
                    triggerHaptic(50);

                    // Reaching 10 = KO!
                    if (next >= 10) {
                        setKnockdownActive(false);
                        setIsRunning(false);
                        setFinished(true);
                        playBeep(900, 1.5);
                        const downedName = knockdownTeam === 'home' ? matchData?.home_team?.name : matchData?.away_team?.name;
                        const winner = knockdownTeam === 'home' ? 'away' : 'home';
                        const winnerName = winner === 'home' ? matchData?.home_team?.name : matchData?.away_team?.name;
                        setFinishReason(`Nocaute (KO - Contagem de 10s sobre ${downedName})`);
                        alert(`💥 NOCAUTE! ${downedName} não levantou na contagem de 10. Vitória de ${winnerName}!`);
                        return 10;
                    }
                    return next;
                });
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [knockdownActive, finished, knockdownTeam, matchData]);

    // Periodic Server Sync
    useEffect(() => {
        if (!id || !isOnline || finished) return;
        const pingInterval = setInterval(async () => {
            const { time: t, isRunning: r, currentRound: cr, isRestPeriod: irp, roundScores: rs, matchData: md } = stateRef.current;
            if (!md) return;
            try {
                addToQueue('patch_match', {
                    match_details: {
                        ...md.match_details,
                        sync_timer: {
                            time: t,
                            isRunning: r,
                            currentRound: cr,
                            isRestPeriod: irp,
                            totalRounds,
                            roundDuration,
                            updated_at: Date.now()
                        },
                        boxe: {
                            roundScores: rs,
                            pointDeductions,
                            warnings
                        }
                    }
                });
            } catch (e) { }
        }, 5000);
        return () => clearInterval(pingInterval);
    }, [id, isOnline, finished, totalRounds, roundDuration, pointDeductions, warnings]);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    // Knockdown Trigger
    const handleTriggerKnockdown = (downedTeam: 'home' | 'away') => {
        triggerHaptic(80);
        setKnockdownTeam(downedTeam);
        setKnockdownCount(1);
        setKnockdownActive(true);

        const nextKD = roundKnockdowns[downedTeam] + 1;
        setRoundKnockdowns(p => ({ ...p, [downedTeam]: nextKD }));

        const fighterName = downedTeam === 'home' ? matchData?.home_team?.name : matchData?.away_team?.name;
        const ev = {
            id: Date.now(),
            type: 'knockdown',
            team: downedTeam,
            time: `R${currentRound} ${formatTime(time)}`,
            player_name: `Knockdown sobre ${fighterName} (${nextKD}º no round)`,
            value: 0
        };
        setEvents(prev => [ev, ...prev]);

        addToQueue('event', {
            event_type: 'knockdown',
            team_id: downedTeam === 'home' ? matchData.home_team_id : matchData.away_team_id,
            minute: `R${currentRound} ${formatTime(time)}`,
            value: 0,
            metadata: { round: currentRound, count: nextKD }
        });

        // 3-Knockdowns in same round rule (TKO)
        if (nextKD >= 3) {
            setKnockdownActive(false);
            setIsRunning(false);
            setFinished(true);
            playBeep(900, 1.5);
            setFinishReason(`TKO (Regra dos 3 Knockdowns no mesmo round)`);
            alert(`🛑 TKO! Regra dos 3 knockdowns no mesmo round acionada. Luta encerrada!`);
        }
    };

    const handleFighterRose = () => {
        triggerHaptic();
        setKnockdownActive(false);
        setKnockdownCount(0);
        setKnockdownTeam(null);
    };

    // Point Deduction (-1 pt)
    const handleDeductPoint = (team: 'home' | 'away') => {
        triggerHaptic(60);
        setPointDeductions(p => ({ ...p, [team]: p[team] + 1 }));
        const fighterName = team === 'home' ? matchData?.home_team?.name : matchData?.away_team?.name;
        const ev = {
            id: Date.now(),
            type: 'point_deduction',
            team,
            time: `R${currentRound} ${formatTime(time)}`,
            player_name: `Dedução de 1 Ponto por Falta (${fighterName})`,
            value: -1
        };
        setEvents(prev => [ev, ...prev]);

        addToQueue('event', {
            event_type: 'point_deduction',
            team_id: team === 'home' ? matchData.home_team_id : matchData.away_team_id,
            minute: `R${currentRound} ${formatTime(time)}`,
            value: -1,
            metadata: { round: currentRound }
        });
    };

    // Warning
    const handleWarning = (team: 'home' | 'away') => {
        triggerHaptic();
        setWarnings(p => ({ ...p, [team]: p[team] + 1 }));
        const fighterName = team === 'home' ? matchData?.home_team?.name : matchData?.away_team?.name;
        const ev = {
            id: Date.now(),
            type: 'warning',
            team,
            time: `R${currentRound} ${formatTime(time)}`,
            player_name: `Advertência do Árbitro (${fighterName})`,
            value: 0
        };
        setEvents(prev => [ev, ...prev]);
        addToQueue('event', {
            event_type: 'warning',
            team_id: team === 'home' ? matchData.home_team_id : matchData.away_team_id,
            minute: `R${currentRound} ${formatTime(time)}`,
            value: 0,
            metadata: { round: currentRound }
        });
    };

    // Save Round Scorecards (Judges 1, 2, 3)
    const handleSaveRoundScore = () => {
        triggerHaptic();
        // Calculate average round score
        const avgHome = Math.round((editingJudgeScores.j1.home + editingJudgeScores.j2.home + editingJudgeScores.j3.home) / 3);
        const avgAway = Math.round((editingJudgeScores.j1.away + editingJudgeScores.j2.away + editingJudgeScores.j3.away) / 3);

        const newScore: RoundScore = {
            round: currentRound,
            home: avgHome,
            away: avgAway,
            judge1: { ...editingJudgeScores.j1 },
            judge2: { ...editingJudgeScores.j2 },
            judge3: { ...editingJudgeScores.j3 }
        };

        const updated = roundScores.filter(r => r.round !== currentRound);
        updated.push(newScore);
        updated.sort((a, b) => a.round - b.round);
        setRoundScores(updated);
        setShowScoreModal(false);

        addToQueue('event', {
            event_type: 'round_score',
            team_id: null,
            minute: `R${currentRound}`,
            value: 0,
            metadata: newScore
        });
    };

    // Total Scores Sum
    const totalHomeJudge1 = roundScores.reduce((acc, r) => acc + r.judge1.home, 0) - pointDeductions.home;
    const totalAwayJudge1 = roundScores.reduce((acc, r) => acc + r.judge1.away, 0) - pointDeductions.away;

    const totalHomeJudge2 = roundScores.reduce((acc, r) => acc + r.judge2.home, 0) - pointDeductions.home;
    const totalAwayJudge2 = roundScores.reduce((acc, r) => acc + r.judge2.away, 0) - pointDeductions.away;

    const totalHomeJudge3 = roundScores.reduce((acc, r) => acc + r.judge3.home, 0) - pointDeductions.home;
    const totalAwayJudge3 = roundScores.reduce((acc, r) => acc + r.judge3.away, 0) - pointDeductions.away;

    // Determine judges decision (UD, MD, SD, Draw)
    const determineDecision = () => {
        let homeWins = 0, awayWins = 0, draws = 0;

        if (totalHomeJudge1 > totalAwayJudge1) homeWins++; else if (totalAwayJudge1 > totalHomeJudge1) awayWins++; else draws++;
        if (totalHomeJudge2 > totalAwayJudge2) homeWins++; else if (totalAwayJudge2 > totalHomeJudge2) awayWins++; else draws++;
        if (totalHomeJudge3 > totalAwayJudge3) homeWins++; else if (totalAwayJudge3 > totalHomeJudge3) awayWins++; else draws++;

        const hName = matchData?.home_team?.name || 'Canto Vermelho';
        const aName = matchData?.away_team?.name || 'Canto Azul';

        if (homeWins === 3) return `Vitória de ${hName} por Decisão Unânime (UD: 3-0)`;
        if (awayWins === 3) return `Vitória de ${aName} por Decisão Unânime (UD: 3-0)`;
        if (homeWins === 2 && draws === 1) return `Vitória de ${hName} por Decisão Majoritária (MD: 2-0-1)`;
        if (awayWins === 2 && draws === 1) return `Vitória de ${aName} por Decisão Majoritária (MD: 2-0-1)`;
        if (homeWins === 2 && awayWins === 1) return `Vitória de ${hName} por Decisão Dividida (SD: 2-1)`;
        if (awayWins === 2 && homeWins === 1) return `Vitória de ${aName} por Decisão Dividida (SD: 2-1)`;
        if (draws >= 2 || (homeWins === 1 && awayWins === 1 && draws === 1)) return `Empate (Draw: Juízes divergentes/empatados)`;
        return `Decisão por Pontos`;
    };

    // Confirm Finish
    const handleConfirmFinish = async () => {
        registerSystemEvent('match_end', `Boxe Encerrado: ${finishReason}`);
        const avgHomeTotal = Math.round((totalHomeJudge1 + totalHomeJudge2 + totalHomeJudge3) / 3);
        const avgAwayTotal = Math.round((totalAwayJudge1 + totalAwayJudge2 + totalAwayJudge3) / 3);

        await addToQueue('finish', {
            home_score: avgHomeTotal,
            away_score: avgAwayTotal,
            match_details: {
                ...matchData?.match_details,
                boxe: {
                    totalRounds,
                    roundScores,
                    judges: {
                        judge1: { home: totalHomeJudge1, away: totalAwayJudge1 },
                        judge2: { home: totalHomeJudge2, away: totalAwayJudge2 },
                        judge3: { home: totalHomeJudge3, away: totalAwayJudge3 }
                    },
                    pointDeductions,
                    warnings,
                    finish_reason: finishReason
                }
            }
        });
        navigate(-1);
    };

    if (loading || !matchData) {
        return (
            <div className="min-h-screen bg-neutral-950 flex flex-col items-center justify-center text-white p-4">
                <RefreshCw size={36} className="animate-spin text-red-500 mb-3" />
                <span className="font-bold text-sm tracking-widest uppercase">Carregando Súmula de Boxe...</span>
            </div>
        );
    }

    const homeName = matchData.home_team?.name || 'Canto Vermelho';
    const awayName = matchData.away_team?.name || 'Canto Azul';

    return (
        <div className="min-h-screen bg-neutral-950 text-white font-sans pb-28 select-none">
            {/* Offline Shield Banner */}
            {!isOnline && (
                <div className="fixed top-0 left-0 w-full bg-red-600 text-white text-[10px] font-black py-1 px-3 z-50 flex items-center justify-between shadow-lg">
                    <div className="flex items-center gap-1.5"><AlertOctagon size={13} className="animate-pulse" /> SISTEMA OFFLINE</div>
                    <span>{pendingCount} PENDENTES</span>
                </div>
            )}
            {isOnline && pendingCount > 0 && (
                <div className="fixed top-0 left-0 w-full bg-amber-600 text-white text-[10px] font-black py-1 px-3 z-50 flex items-center justify-between shadow-lg">
                    <div className="flex items-center gap-1.5"><RefreshCw size={13} className="animate-spin" /> SINCRONIZANDO COM SERVIDOR</div>
                    <span>{pendingCount} RESTANTES</span>
                </div>
            )}

            {/* Top Bar Navigation */}
            <div className="bg-gradient-to-r from-red-950 via-neutral-900 to-blue-950 border-b border-neutral-800 px-3 py-2.5 sticky top-0 z-40 flex items-center justify-between shadow-xl">
                <button onClick={() => navigate(-1)} className="p-2 bg-neutral-800/80 hover:bg-neutral-700 active:scale-95 rounded-xl transition border border-neutral-700/50">
                    <ArrowLeft size={18} />
                </button>
                <div className="text-center">
                    <div className="flex items-center justify-center gap-1.5">
                        <Award size={15} className="text-red-400" />
                        <span className="text-xs font-black tracking-wider uppercase bg-gradient-to-r from-red-400 to-amber-200 bg-clip-text text-transparent">
                            Boxe Oficial (10-Point Must)
                        </span>
                    </div>
                    <span className="text-[10px] font-bold text-neutral-400">
                        {isRestPeriod ? '⏸️ INTERVALO ENTRE ROUNDS' : `ROUND ${currentRound} DE ${totalRounds}`}
                    </span>
                </div>
                <button
                    onClick={() => setShowSettings(!showSettings)}
                    className="p-2 bg-neutral-800/80 hover:bg-neutral-700 active:scale-95 rounded-xl transition border border-neutral-700/50 text-neutral-300"
                    title="Configurar Rounds"
                >
                    <Settings size={18} />
                </button>
            </div>

            {/* Settings Drawer */}
            {showSettings && (
                <div className="bg-neutral-900 border-b border-red-600/40 p-3 mx-2 my-2 rounded-2xl shadow-2xl backdrop-blur animate-in fade-in slide-in-from-top-2">
                    <div className="text-xs font-black text-amber-400 uppercase mb-2 flex items-center gap-1.5">
                        <Settings size={13} /> Configuração da Luta de Boxe
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 mb-2">
                        {[3, 4, 6, 8, 10, 12].map(r => (
                            <button
                                key={r}
                                onClick={() => { setTotalRounds(r); setShowSettings(false); }}
                                className={`text-[10px] font-bold py-1.5 rounded-xl border text-center ${totalRounds === r ? 'bg-red-600 text-white border-red-400' : 'bg-neutral-800 text-neutral-300 border-neutral-700'}`}
                            >
                                {r} Rounds
                            </button>
                        ))}
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => { setRoundDuration(180); setTime(180); setShowSettings(false); }}
                            className={`flex-1 text-[10px] font-bold py-1.5 rounded-xl border text-center ${roundDuration === 180 ? 'bg-amber-600 text-white' : 'bg-neutral-800 text-neutral-300'}`}
                        >
                            3 Minutos (Padrão)
                        </button>
                        <button
                            onClick={() => { setRoundDuration(120); setTime(120); setShowSettings(false); }}
                            className={`flex-1 text-[10px] font-bold py-1.5 rounded-xl border text-center ${roundDuration === 120 ? 'bg-amber-600 text-white' : 'bg-neutral-800 text-neutral-300'}`}
                        >
                            2 Minutos (Feminino/Amador)
                        </button>
                    </div>
                </div>
            )}

            {/* Scoreboard Hero Section */}
            <div className="p-3 max-w-4xl mx-auto">
                {/* Timer Box */}
                <div className="bg-gradient-to-b from-neutral-900 to-black border-2 border-neutral-800 rounded-3xl p-3 mb-3 shadow-2xl flex flex-col items-center">
                    <div className="flex items-center gap-2 w-full justify-between px-2 mb-1">
                        <span className="text-[10px] font-bold tracking-widest uppercase text-neutral-400">
                            {isRestPeriod ? 'Intervalo (1 minuto)' : `Round ${currentRound}`}
                        </span>
                        <button
                            onClick={() => setShowScoreModal(true)}
                            className="text-[9px] font-black uppercase px-2 py-0.5 bg-amber-600 text-white rounded-lg shadow border border-amber-400"
                        >
                            Papeleta do Round
                        </button>
                    </div>

                    <div className={`text-6xl sm:text-7xl font-black font-mono tracking-tight my-1 ${isRestPeriod ? 'text-amber-400' : time <= 10 && time > 0 ? 'text-red-500 animate-pulse' : 'text-white'}`}>
                        {formatTime(time)}
                    </div>

                    <div className="flex items-center gap-2 mt-2 w-full max-w-xs">
                        <button
                            onClick={() => { triggerHaptic(); setIsRunning(!isRunning); }}
                            disabled={finished}
                            className={`flex-1 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition flex items-center justify-center gap-1.5 ${isRunning ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'}`}
                        >
                            {isRunning ? <><Pause size={14} /> Stop (Pausar)</> : <><Play size={14} /> Box (Iniciar)</>}
                        </button>
                        <button
                            onClick={() => {
                                // Jump to next round or rest
                                if (!isRestPeriod) {
                                    setIsRestPeriod(true);
                                    setTime(restDuration);
                                    setShowScoreModal(true);
                                } else {
                                    if (currentRound < totalRounds) {
                                        setCurrentRound(r => r + 1);
                                        setIsRestPeriod(false);
                                        setTime(roundDuration);
                                    }
                                }
                            }}
                            className="px-3.5 py-2.5 bg-neutral-800 hover:bg-neutral-700 active:scale-95 rounded-2xl text-neutral-300 border border-neutral-700 transition"
                            title="Próximo Round / Intervalo"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>

                {/* Knockdown 10-Second Live Banner */}
                {knockdownActive && (
                    <div className="bg-gradient-to-r from-red-600 to-orange-600 border-2 border-yellow-300 rounded-3xl p-4 mb-3 text-center shadow-2xl animate-pulse">
                        <span className="text-xs font-black uppercase tracking-widest text-yellow-200 block">
                            🥊 CONTAGEM OFICIAL DE KNOCKDOWN!
                        </span>
                        <div className="text-6xl font-black font-mono text-white my-1">{knockdownCount} / 10</div>
                        <p className="text-xs font-bold text-white mb-2">
                            Lutador no chão: {knockdownTeam === 'home' ? homeName : awayName}
                        </p>
                        <button
                            onClick={handleFighterRose}
                            className="w-full py-2.5 bg-white hover:bg-neutral-100 active:scale-95 rounded-xl font-black text-xs uppercase text-black shadow-lg"
                        >
                            ✓ Lutador Levantou em Condições (Continuar)
                        </button>
                    </div>
                )}

                {/* Fighters Heads-Up Scorecards (Red Corner vs Blue Corner) */}
                <div className="grid grid-cols-2 gap-2.5 mb-3">
                    {/* Red Corner (Home) */}
                    <div className="bg-gradient-to-b from-red-950/60 to-black border-2 border-red-600 rounded-3xl p-3 shadow-xl flex flex-col justify-between relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-red-600"></div>
                        <div className="text-center">
                            <span className="text-[10px] font-black uppercase tracking-widest text-red-400">Canto Vermelho</span>
                            <h2 className="text-sm font-black text-white truncate mt-0.5">{homeName}</h2>
                        </div>

                        {/* Cartões dos 3 Juízes */}
                        <div className="grid grid-cols-3 gap-1 my-2 text-center">
                            <div className="bg-neutral-900 rounded-xl p-1.5 border border-neutral-800">
                                <span className="text-[8px] text-neutral-400 uppercase block">Juiz 1</span>
                                <span className="text-2xl font-black font-mono text-white">{totalHomeJudge1}</span>
                            </div>
                            <div className="bg-neutral-900 rounded-xl p-1.5 border border-neutral-800">
                                <span className="text-[8px] text-neutral-400 uppercase block">Juiz 2</span>
                                <span className="text-2xl font-black font-mono text-white">{totalHomeJudge2}</span>
                            </div>
                            <div className="bg-neutral-900 rounded-xl p-1.5 border border-neutral-800">
                                <span className="text-[8px] text-neutral-400 uppercase block">Juiz 3</span>
                                <span className="text-2xl font-black font-mono text-white">{totalHomeJudge3}</span>
                            </div>
                        </div>

                        <div className="flex justify-between text-[10px] font-bold text-neutral-400 px-1 pt-1 border-t border-neutral-800">
                            <span>Deduções: -{pointDeductions.home}</span>
                            <span>Avisos: {warnings.home}</span>
                        </div>
                    </div>

                    {/* Blue Corner (Away) */}
                    <div className="bg-gradient-to-b from-blue-950/60 to-black border-2 border-blue-600 rounded-3xl p-3 shadow-xl flex flex-col justify-between relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-blue-600"></div>
                        <div className="text-center">
                            <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Canto Azul</span>
                            <h2 className="text-sm font-black text-white truncate mt-0.5">{awayName}</h2>
                        </div>

                        {/* Cartões dos 3 Juízes */}
                        <div className="grid grid-cols-3 gap-1 my-2 text-center">
                            <div className="bg-neutral-900 rounded-xl p-1.5 border border-neutral-800">
                                <span className="text-[8px] text-neutral-400 uppercase block">Juiz 1</span>
                                <span className="text-2xl font-black font-mono text-white">{totalAwayJudge1}</span>
                            </div>
                            <div className="bg-neutral-900 rounded-xl p-1.5 border border-neutral-800">
                                <span className="text-[8px] text-neutral-400 uppercase block">Juiz 2</span>
                                <span className="text-2xl font-black font-mono text-white">{totalAwayJudge2}</span>
                            </div>
                            <div className="bg-neutral-900 rounded-xl p-1.5 border border-neutral-800">
                                <span className="text-[8px] text-neutral-400 uppercase block">Juiz 3</span>
                                <span className="text-2xl font-black font-mono text-white">{totalAwayJudge3}</span>
                            </div>
                        </div>

                        <div className="flex justify-between text-[10px] font-bold text-neutral-400 px-1 pt-1 border-t border-neutral-800">
                            <span>Deduções: -{pointDeductions.away}</span>
                            <span>Avisos: {warnings.away}</span>
                        </div>
                    </div>
                </div>

                {/* Score Action Buttons (2-Column Mobile Grid) */}
                <div className="grid grid-cols-2 gap-2.5">
                    {(['home', 'away'] as const).map(team => {
                        const isHome = team === 'home';
                        const theme = isHome ? 'red' : 'blue';
                        return (
                            <div key={team} className="space-y-1.5">
                                {/* KNOCKDOWN BOTÃO */}
                                <button
                                    onClick={() => handleTriggerKnockdown(team)}
                                    disabled={finished || knockdownActive}
                                    className="w-full py-3 bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-500 hover:to-orange-500 active:scale-95 rounded-2xl font-black text-xs uppercase tracking-wider text-white border-b-4 border-orange-950 shadow-lg transition"
                                >
                                    🥊 Knockdown sofrido<br /><span className="text-[9px] font-normal opacity-90">Contagem de 10 seg</span>
                                </button>

                                {/* DEDUÇÃO DE PONTO (-1 PT) */}
                                <button
                                    onClick={() => handleDeductPoint(team)}
                                    disabled={finished}
                                    className="w-full py-2 bg-neutral-800 hover:bg-neutral-700 active:scale-95 rounded-xl font-bold text-[11px] text-red-400 border border-neutral-700 flex items-center justify-center gap-1"
                                >
                                    <ShieldAlert size={13} /> -1 Ponto (Dedução)
                                </button>

                                {/* ADVERTÊNCIA */}
                                <button
                                    onClick={() => handleWarning(team)}
                                    disabled={finished}
                                    className="w-full py-1.5 bg-neutral-900 hover:bg-neutral-800 active:scale-95 rounded-xl font-bold text-[10px] text-amber-300 border border-neutral-800"
                                >
                                    + Advertência Árbitro
                                </button>
                            </div>
                        );
                    })}
                </div>

                {/* Rounds Scoreboard Table (Round by Round 10-Point Must) */}
                <div className="mt-4 bg-neutral-900/90 border border-neutral-800 rounded-2xl p-3 shadow-lg">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-black uppercase text-amber-400">Papeletas dos Rounds ({roundScores.length} de {totalRounds})</span>
                        <button
                            onClick={() => setShowScoreModal(true)}
                            className="text-[10px] font-bold text-neutral-300 hover:text-white"
                        >
                            + Lançar Round Atual
                        </button>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-center text-xs">
                            <thead>
                                <tr className="text-neutral-500 text-[10px] uppercase border-b border-neutral-800">
                                    <th className="py-1">Round</th>
                                    <th>Juiz 1 (V x A)</th>
                                    <th>Juiz 2 (V x A)</th>
                                    <th>Juiz 3 (V x A)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {roundScores.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="py-4 text-neutral-600 text-xs italic">
                                            Nenhum round pontuado ainda. Lançamento ao fim de cada round.
                                        </td>
                                    </tr>
                                ) : (
                                    roundScores.map(r => (
                                        <tr key={r.round} className="border-b border-neutral-800/50">
                                            <td className="py-1.5 font-bold text-amber-400">R{r.round}</td>
                                            <td className="font-mono">{r.judge1.home} - {r.judge1.away}</td>
                                            <td className="font-mono">{r.judge2.home} - {r.judge2.away}</td>
                                            <td className="font-mono">{r.judge3.home} - {r.judge3.away}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Action Bar (Finish Match) */}
                <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-neutral-800">
                    <span className="text-xs text-neutral-400 truncate">{determineDecision()}</span>
                    <button
                        onClick={() => {
                            setFinishReason(determineDecision());
                            setShowFinishModal(true);
                        }}
                        className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-500 active:scale-95 rounded-xl text-xs font-black uppercase text-white shadow-lg transition"
                    >
                        <Flag size={14} /> Encerrar Luta
                    </button>
                </div>
            </div>

            {/* Scorecard Modal (10-Point Must for Current Round) */}
            {showScoreModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-neutral-900 border-2 border-amber-600 rounded-3xl p-5 w-full max-w-sm shadow-2xl animate-in zoom-in-95">
                        <div className="text-center mb-3">
                            <span className="text-[10px] font-black uppercase text-amber-400 tracking-widest">Papeleta Oficial (10-Point Must)</span>
                            <h3 className="text-base font-black text-white">Pontuar Round {currentRound}</h3>
                            <p className="text-[11px] text-neutral-400">
                                Padrão: 10-9 (normal) | 10-8 (knockdown/domínio) | 10-7 (múltiplos KD)
                            </p>
                        </div>

                        {/* 3 Judges Scoring Inputs */}
                        <div className="space-y-3 mb-4">
                            {[1, 2, 3].map(jNum => {
                                const jKey = `j${jNum}` as 'j1' | 'j2' | 'j3';
                                const curVal = editingJudgeScores[jKey];
                                return (
                                    <div key={jNum} className="bg-neutral-950 p-2.5 rounded-2xl border border-neutral-800">
                                        <span className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">Juiz Lateral {jNum}</span>
                                        <div className="flex items-center gap-2">
                                            <div className="flex-1 text-center">
                                                <span className="text-[9px] text-red-400 font-bold block truncate">{homeName}</span>
                                                <select
                                                    value={curVal.home}
                                                    onChange={e => setEditingJudgeScores(p => ({
                                                        ...p,
                                                        [jKey]: { ...p[jKey], home: parseInt(e.target.value) }
                                                    }))}
                                                    className="w-full bg-neutral-900 border border-neutral-700 rounded-lg p-1.5 text-center text-xs font-bold text-white"
                                                >
                                                    <option value={10}>10</option>
                                                    <option value={9}>9</option>
                                                    <option value={8}>8</option>
                                                    <option value={7}>7</option>
                                                </select>
                                            </div>
                                            <span className="font-bold text-neutral-500 text-xs">x</span>
                                            <div className="flex-1 text-center">
                                                <span className="text-[9px] text-blue-400 font-bold block truncate">{awayName}</span>
                                                <select
                                                    value={curVal.away}
                                                    onChange={e => setEditingJudgeScores(p => ({
                                                        ...p,
                                                        [jKey]: { ...p[jKey], away: parseInt(e.target.value) }
                                                    }))}
                                                    className="w-full bg-neutral-900 border border-neutral-700 rounded-lg p-1.5 text-center text-xs font-bold text-white"
                                                >
                                                    <option value={10}>10</option>
                                                    <option value={9}>9</option>
                                                    <option value={8}>8</option>
                                                    <option value={7}>7</option>
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="flex gap-2">
                            <button
                                onClick={() => setShowScoreModal(false)}
                                className="flex-1 py-2.5 bg-neutral-800 hover:bg-neutral-700 rounded-xl text-xs font-bold text-neutral-300 transition"
                            >
                                Fechar
                            </button>
                            <button
                                onClick={handleSaveRoundScore}
                                className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-500 rounded-xl text-xs font-black uppercase text-white shadow-lg transition"
                            >
                                Salvar Pontuação
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Finish Match Modal */}
            {showFinishModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-neutral-900 border-2 border-neutral-700 rounded-3xl p-5 w-full max-w-sm shadow-2xl animate-in zoom-in-95">
                        <div className="text-center mb-3">
                            <Swords size={28} className="mx-auto text-red-500 mb-1" />
                            <h3 className="text-base font-black text-white uppercase">Encerrar Combate de Boxe</h3>
                            <p className="text-xs text-neutral-400 mt-1">{determineDecision()}</p>
                        </div>

                        <label className="text-[10px] font-black uppercase text-neutral-400 mb-1 block">Forma Oficial de Vitória (Regulamento WBC/CBB):</label>
                        <select
                            value={finishReason}
                            onChange={e => setFinishReason(e.target.value)}
                            className="w-full bg-neutral-950 border border-neutral-700 rounded-xl p-2.5 text-xs text-white mb-4 focus:outline-none focus:border-red-500"
                        >
                            <option value="Decisão Unânime (UD)">Decisão Unânime (UD - 3 Juízes)</option>
                            <option value="Decisão Majoritária (MD)">Decisão Majoritária (MD - 2 Juízes + 1 Empate)</option>
                            <option value="Decisão Dividida (SD)">Decisão Dividida (SD - 2 Juízes x 1 Juiz)</option>
                            <option value="Empate (Draw)">Empate (Draw)</option>
                            <option value="Nocaute (KO)">Nocaute (KO - Contagem de 10s)</option>
                            <option value="Nocaute Técnico (TKO / RSC)">Nocaute Técnico (TKO / Interrupção Árbitro)</option>
                            <option value="Interrupção Médica por Lesão/Corte">Interrupção Médica por Lesão/Corte</option>
                            <option value="Desistência do Córner (Toalha)">Desistência do Córner (Jogada da Toalha)</option>
                            <option value="Decisão Técnica (TD)">Decisão Técnica (Corte Acidental)</option>
                            <option value="Desclassificação (DQ)">Desclassificação (DQ - Falta Grave/Reiterada)</option>
                            <option value="W.O. (Walkover)">W.O. (Walkover - Não comparecimento)</option>
                        </select>

                        <div className="flex gap-2">
                            <button
                                onClick={() => setShowFinishModal(false)}
                                className="flex-1 py-2.5 bg-neutral-800 hover:bg-neutral-700 rounded-xl text-xs font-bold text-neutral-300 transition"
                            >
                                Voltar
                            </button>
                            <button
                                onClick={handleConfirmFinish}
                                className="flex-1 py-2.5 bg-red-600 hover:bg-red-500 rounded-xl text-xs font-black uppercase text-white shadow-lg transition"
                            >
                                Confirmar e Salvar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
