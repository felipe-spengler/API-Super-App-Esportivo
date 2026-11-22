import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft, Award, Clock, AlertOctagon, RefreshCw, Undo2,
    ShieldAlert, Swords, Flag, Settings, Play, Pause, ChevronRight, Droplet
} from 'lucide-react';
import api from '../../services/api';
import { useOfflineResilience } from '../../hooks/useOfflineResilience';

interface MuayThaiRoundScore {
    round: number;
    home: number;
    away: number;
    judge1: { home: number; away: number };
    judge2: { home: number; away: number };
    judge3: { home: number; away: number };
}

export function SumulaMuayThai() {
    const { id } = useParams();
    const navigate = useNavigate();

    // Loading & Match Data
    const [loading, setLoading] = useState(true);
    const [matchData, setMatchData] = useState<any>(null);
    const [serverTimerLoaded, setServerTimerLoaded] = useState(false);

    // Muay Thai Modality: Profissional (5 rounds x 3 min, rest 2 min) or Amador (3 rounds x 3 min, rest 1 min)
    const [modality, setModality] = useState<'prof' | 'amador'>('prof');
    const [totalRounds, setTotalRounds] = useState(5);
    const [roundDuration, setRoundDuration] = useState(180);
    const [restDuration, setRestDuration] = useState(120); // 2 min in pro, 1 min in amateur

    // Match Execution
    const [currentRound, setCurrentRound] = useState(1);
    const [isRestPeriod, setIsRestPeriod] = useState(false);
    const [time, setTime] = useState(180);
    const [isRunning, setIsRunning] = useState(false);
    const [finished, setFinished] = useState(false);
    const [showSettings, setShowSettings] = useState(false);

    // Knockdown Counter (10s)
    const [knockdownActive, setKnockdownActive] = useState(false);
    const [knockdownTeam, setKnockdownTeam] = useState<'home' | 'away' | null>(null);
    const [knockdownCount, setKnockdownCount] = useState(0);
    const [roundKnockdowns, setRoundKnockdowns] = useState({ home: 0, away: 0 });
    const [totalKnockdowns, setTotalKnockdowns] = useState({ home: 0, away: 0 });

    // 8 Weapons Strike Trackers (for quick statistics)
    const [strikes, setStrikes] = useState({
        home: { kicks: 0, knees: 0, elbows: 0, punches: 0, clinches: 0 },
        away: { kicks: 0, knees: 0, elbows: 0, punches: 0, clinches: 0 }
    });

    // Deductions & Warnings
    const [pointDeductions, setPointDeductions] = useState({ home: 0, away: 0 });
    const [elbowCuts, setElbowCuts] = useState({ home: 0, away: 0 });

    // 3 Judges Official Scorecards (Thai 10-Point Must)
    const [roundScores, setRoundScores] = useState<MuayThaiRoundScore[]>([]);
    const [events, setEvents] = useState<any[]>([]);

    // Modals
    const [showFinishModal, setShowFinishModal] = useState(false);
    const [finishReason, setFinishReason] = useState('Decisão Unânime dos Juízes');
    const [showScoreModal, setShowScoreModal] = useState(false);
    const [editingJudgeScores, setEditingJudgeScores] = useState({
        j1: { home: 10, away: 9 },
        j2: { home: 10, away: 9 },
        j3: { home: 10, away: 9 }
    });

    // Resilience Shield
    const { isOnline, pendingCount, addToQueue, registerSystemEvent } = useOfflineResilience(id, 'MuayThai', async (action, data) => {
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

    const playBeep = (freq = 650, duration = 0.3) => {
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
                        if (st.modality) setModality(st.modality);
                        setServerTimerLoaded(true);
                    }
                    if (data.match.match_details?.muaythai?.roundScores) {
                        setRoundScores(data.match.match_details.muaythai.roundScores);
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

    // Timer & Interval Loop
    useEffect(() => {
        let interval: any = null;
        if (isRunning && !finished) {
            interval = setInterval(() => {
                setTime(t => {
                    if (t <= 1) {
                        playBeep(850, 1.2); // Gong
                        if (!isRestPeriod) {
                            setIsRestPeriod(true);
                            setShowScoreModal(true);
                            return restDuration;
                        } else {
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

    // Knockdown 10-Second Counter
    useEffect(() => {
        let interval: any = null;
        if (knockdownActive && !finished && knockdownTeam) {
            interval = setInterval(() => {
                setKnockdownCount(c => {
                    const next = c + 1;
                    playBeep(480, 0.2);
                    triggerHaptic(50);

                    if (next >= 10) {
                        setKnockdownActive(false);
                        setIsRunning(false);
                        setFinished(true);
                        playBeep(950, 1.5);
                        const downedName = knockdownTeam === 'home' ? matchData?.home_team?.name : matchData?.away_team?.name;
                        const winner = knockdownTeam === 'home' ? 'away' : 'home';
                        const winnerName = winner === 'home' ? matchData?.home_team?.name : matchData?.away_team?.name;
                        setFinishReason(`KO (Nocaute - Contagem de 10s sobre ${downedName})`);
                        alert(`🥊 NOCAUTE (KO)! ${downedName} não levantou na contagem de 10. Vitória de ${winnerName}!`);
                        return 10;
                    }
                    return next;
                });
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [knockdownActive, finished, knockdownTeam, matchData]);

    // Server Sync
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
                            modality,
                            totalRounds,
                            roundDuration,
                            updated_at: Date.now()
                        },
                        muaythai: {
                            roundScores: rs,
                            pointDeductions,
                            strikes,
                            elbowCuts
                        }
                    }
                });
            } catch (e) { }
        }, 5000);
        return () => clearInterval(pingInterval);
    }, [id, isOnline, finished, modality, totalRounds, roundDuration, pointDeductions, strikes, elbowCuts]);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    // Register Strike Action (Effective 8 weapons: Middle Kick, Knee, Elbow, Teep, Clinch)
    const handleRegisterStrike = (team: 'home' | 'away', weapon: 'kicks' | 'knees' | 'elbows' | 'punches' | 'clinches') => {
        triggerHaptic(30);
        setStrikes(prev => ({
            ...prev,
            [team]: { ...prev[team], [weapon]: prev[team][weapon] + 1 }
        }));
    };

    // Trigger Knockdown
    const handleTriggerKnockdown = (downedTeam: 'home' | 'away') => {
        triggerHaptic(80);
        setKnockdownTeam(downedTeam);
        setKnockdownCount(1);
        setKnockdownActive(true);

        const nextKD = roundKnockdowns[downedTeam] + 1;
        const nextTotalKD = totalKnockdowns[downedTeam] + 1;
        setRoundKnockdowns(p => ({ ...p, [downedTeam]: nextKD }));
        setTotalKnockdowns(p => ({ ...p, [downedTeam]: nextTotalKD }));

        const fighterName = downedTeam === 'home' ? matchData?.home_team?.name : matchData?.away_team?.name;
        const ev = {
            id: Date.now(),
            type: 'muaythai_knockdown',
            team: downedTeam,
            time: `R${currentRound} ${formatTime(time)}`,
            player_name: `Knockdown sobre ${fighterName} (${nextKD}º no round)`,
            value: 0
        };
        setEvents(prev => [ev, ...prev]);

        addToQueue('event', {
            event_type: 'muaythai_knockdown',
            team_id: downedTeam === 'home' ? matchData.home_team_id : matchData.away_team_id,
            minute: `R${currentRound} ${formatTime(time)}`,
            value: 0,
            metadata: { round: currentRound, round_count: nextKD, total_count: nextTotalKD }
        });

        // IFMA / WMC Rule: 3 Knockdowns in same round OR 4 in entire match = TKO!
        if (nextKD >= 3 || nextTotalKD >= 4) {
            setKnockdownActive(false);
            setIsRunning(false);
            setFinished(true);
            playBeep(950, 1.5);
            setFinishReason(`TKO (Interrupção por 3 Knockdowns no mesmo round / 4 na luta)`);
            alert(`🛑 TKO NO MUAY THAI! Limite de knockdowns atingido. Vitória por nocaute técnico!`);
        }
    };

    // Register Elbow Cut (Interrupção Médica comum por Cotovelada)
    const handleRegisterElbowCut = (cutTeam: 'home' | 'away') => {
        triggerHaptic(60);
        setElbowCuts(p => ({ ...p, [cutTeam]: p[cutTeam] + 1 }));
        const fighterName = cutTeam === 'home' ? matchData?.home_team?.name : matchData?.away_team?.name;
        const ev = {
            id: Date.now(),
            type: 'muaythai_elbow_cut',
            team: cutTeam,
            time: `R${currentRound} ${formatTime(time)}`,
            player_name: `Corte por Cotovelada / Parada Médica (${fighterName})`,
            value: 0
        };
        setEvents(prev => [ev, ...prev]);

        addToQueue('event', {
            event_type: 'muaythai_elbow_cut',
            team_id: cutTeam === 'home' ? matchData.home_team_id : matchData.away_team_id,
            minute: `R${currentRound} ${formatTime(time)}`,
            value: 0,
            metadata: { round: currentRound }
        });
    };

    // Save Round Score
    const handleSaveRoundScore = () => {
        triggerHaptic();
        const avgHome = Math.round((editingJudgeScores.j1.home + editingJudgeScores.j2.home + editingJudgeScores.j3.home) / 3);
        const avgAway = Math.round((editingJudgeScores.j1.away + editingJudgeScores.j2.away + editingJudgeScores.j3.away) / 3);

        const newScore: MuayThaiRoundScore = {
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
            event_type: 'muaythai_round_score',
            team_id: null,
            minute: `R${currentRound}`,
            value: 0,
            metadata: newScore
        });
    };

    // Judges Totals
    const totalHomeJ1 = roundScores.reduce((acc, r) => acc + r.judge1.home, 0) - pointDeductions.home;
    const totalAwayJ1 = roundScores.reduce((acc, r) => acc + r.judge1.away, 0) - pointDeductions.away;

    const totalHomeJ2 = roundScores.reduce((acc, r) => acc + r.judge2.home, 0) - pointDeductions.home;
    const totalAwayJ2 = roundScores.reduce((acc, r) => acc + r.judge2.away, 0) - pointDeductions.away;

    const totalHomeJ3 = roundScores.reduce((acc, r) => acc + r.judge3.home, 0) - pointDeductions.home;
    const totalAwayJ3 = roundScores.reduce((acc, r) => acc + r.judge3.away, 0) - pointDeductions.away;

    const determineDecision = () => {
        let homeWins = 0, awayWins = 0, draws = 0;
        if (totalHomeJ1 > totalAwayJ1) homeWins++; else if (totalAwayJ1 > totalHomeJ1) awayWins++; else draws++;
        if (totalHomeJ2 > totalAwayJ2) homeWins++; else if (totalAwayJ2 > totalHomeJ2) awayWins++; else draws++;
        if (totalHomeJ3 > totalAwayJ3) homeWins++; else if (totalAwayJ3 > totalHomeJ3) awayWins++; else draws++;

        const hName = matchData?.home_team?.name || 'Canto Vermelho';
        const aName = matchData?.away_team?.name || 'Canto Azul';

        if (homeWins === 3) return `Vitória de ${hName} por Decisão Unânime (3-0)`;
        if (awayWins === 3) return `Vitória de ${aName} por Decisão Unânime (3-0)`;
        if (homeWins === 2 && draws === 1) return `Vitória de ${hName} por Decisão Majoritária (2-0-1)`;
        if (awayWins === 2 && draws === 1) return `Vitória de ${aName} por Decisão Majoritária (2-0-1)`;
        if (homeWins === 2 && awayWins === 1) return `Vitória de ${hName} por Decisão Dividida (2-1)`;
        if (awayWins === 2 && homeWins === 1) return `Vitória de ${aName} por Decisão Dividida (2-1)`;
        if (draws >= 2 || (homeWins === 1 && awayWins === 1 && draws === 1)) return `Empate (Draw)`;
        return `Decisão por Papeleta`;
    };

    const handleConfirmFinish = async () => {
        registerSystemEvent('match_end', `Muay Thai Encerrado: ${finishReason}`);
        const avgHome = Math.round((totalHomeJ1 + totalHomeJ2 + totalHomeJ3) / 3);
        const avgAway = Math.round((totalAwayJ1 + totalAwayJ2 + totalAwayJ3) / 3);

        await addToQueue('finish', {
            home_score: avgHome,
            away_score: avgAway,
            match_details: {
                ...matchData?.match_details,
                muaythai: {
                    modality,
                    totalRounds,
                    roundScores,
                    strikes,
                    elbowCuts,
                    pointDeductions,
                    finish_reason: finishReason
                }
            }
        });
        navigate(-1);
    };

    if (loading || !matchData) {
        return (
            <div className="min-h-screen bg-stone-950 flex flex-col items-center justify-center text-white p-4">
                <RefreshCw size={36} className="animate-spin text-orange-500 mb-3" />
                <span className="font-bold text-sm tracking-widest uppercase">Carregando Súmula de Muay Thai...</span>
            </div>
        );
    }

    const homeName = matchData.home_team?.name || 'Canto Vermelho';
    const awayName = matchData.away_team?.name || 'Canto Azul';

    return (
        <div className="min-h-screen bg-stone-950 text-white font-sans pb-28 select-none">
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
            <div className="bg-gradient-to-r from-red-950 via-stone-900 to-blue-950 border-b border-stone-800 px-3 py-2.5 sticky top-0 z-40 flex items-center justify-between shadow-xl">
                <button onClick={() => navigate(-1)} className="p-2 bg-stone-800/80 hover:bg-stone-700 active:scale-95 rounded-xl transition border border-stone-700/50">
                    <ArrowLeft size={18} />
                </button>
                <div className="text-center">
                    <div className="flex items-center justify-center gap-1.5">
                        <Award size={15} className="text-orange-400" />
                        <span className="text-xs font-black tracking-wider uppercase bg-gradient-to-r from-orange-400 to-amber-200 bg-clip-text text-transparent">
                            Muay Thai ({modality === 'prof' ? 'Profissional WMC' : 'Amador IFMA'})
                        </span>
                    </div>
                    <span className="text-[10px] font-bold text-stone-400">
                        {isRestPeriod ? '⏸️ INTERVALO DE DESCANSO' : `ROUND ${currentRound} DE ${totalRounds}`}
                    </span>
                </div>
                <button
                    onClick={() => setShowSettings(!showSettings)}
                    className="p-2 bg-stone-800/80 hover:bg-stone-700 active:scale-95 rounded-xl transition border border-stone-700/50 text-stone-300"
                    title="Configurações"
                >
                    <Settings size={18} />
                </button>
            </div>

            {/* Settings Drawer */}
            {showSettings && (
                <div className="bg-stone-900 border-b border-orange-600/40 p-3 mx-2 my-2 rounded-2xl shadow-2xl backdrop-blur animate-in fade-in slide-in-from-top-2">
                    <div className="text-xs font-black text-orange-400 uppercase mb-2 flex items-center gap-1.5">
                        <Settings size={13} /> Formato do Combate
                    </div>
                    <div className="grid grid-cols-2 gap-2 mb-2">
                        <button
                            onClick={() => {
                                setModality('prof');
                                setTotalRounds(5);
                                setRoundDuration(180);
                                setRestDuration(120);
                                setTime(180);
                                setShowSettings(false);
                            }}
                            className={`p-2.5 rounded-xl text-left border ${modality === 'prof' ? 'bg-orange-600 text-white border-orange-400' : 'bg-stone-800 text-stone-300 border-stone-700'}`}
                        >
                            <span className="text-xs font-black block">Profissional (WMC)</span>
                            <span className="text-[10px] opacity-80">5 Rounds x 3 min (2 min descanso)</span>
                        </button>
                        <button
                            onClick={() => {
                                setModality('amador');
                                setTotalRounds(3);
                                setRoundDuration(180);
                                setRestDuration(60);
                                setTime(180);
                                setShowSettings(false);
                            }}
                            className={`p-2.5 rounded-xl text-left border ${modality === 'amador' ? 'bg-orange-600 text-white border-orange-400' : 'bg-stone-800 text-stone-300 border-stone-700'}`}
                        >
                            <span className="text-xs font-black block">Amador (IFMA)</span>
                            <span className="text-[10px] opacity-80">3 Rounds x 3 min (1 min descanso)</span>
                        </button>
                    </div>
                </div>
            )}

            {/* Scoreboard Hero Section */}
            <div className="p-3 max-w-4xl mx-auto">
                {/* Timer Box */}
                <div className="bg-gradient-to-b from-stone-900 to-black border-2 border-stone-800 rounded-3xl p-3 mb-3 shadow-2xl flex flex-col items-center">
                    <div className="flex items-center gap-2 w-full justify-between px-2 mb-1">
                        <span className="text-[10px] font-bold tracking-widest uppercase text-stone-400">
                            {isRestPeriod ? 'Intervalo (Rest)' : `Round ${currentRound}`}
                        </span>
                        <button
                            onClick={() => setShowScoreModal(true)}
                            className="text-[9px] font-black uppercase px-2 py-0.5 bg-orange-600 text-white rounded-lg shadow border border-orange-400"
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
                            {isRunning ? <><Pause size={14} /> Break / Stop</> : <><Play size={14} /> Chok (Começar)</>}
                        </button>
                        <button
                            onClick={() => {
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
                            className="px-3.5 py-2.5 bg-stone-800 hover:bg-stone-700 active:scale-95 rounded-2xl text-stone-300 border border-stone-700 transition"
                            title="Próximo Round / Intervalo"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>

                {/* Knockdown 10-Second Banner */}
                {knockdownActive && (
                    <div className="bg-gradient-to-r from-red-600 to-orange-600 border-2 border-yellow-300 rounded-3xl p-4 mb-3 text-center shadow-2xl animate-pulse">
                        <span className="text-xs font-black uppercase tracking-widest text-yellow-200 block">
                            🥊 CONTAGEM DE KNOCKDOWN (MUAY THAI)!
                        </span>
                        <div className="text-6xl font-black font-mono text-white my-1">{knockdownCount} / 10</div>
                        <p className="text-xs font-bold text-white mb-2">
                            Lutador no chão: {knockdownTeam === 'home' ? homeName : awayName}
                        </p>
                        <button
                            onClick={() => {
                                triggerHaptic();
                                setKnockdownActive(false);
                                setKnockdownCount(0);
                                setKnockdownTeam(null);
                            }}
                            className="w-full py-2.5 bg-white hover:bg-neutral-100 active:scale-95 rounded-xl font-black text-xs uppercase text-black shadow-lg"
                        >
                            ✓ Lutador em Posição de Combate
                        </button>
                    </div>
                )}

                {/* Fighters Heads-Up Display (Red vs Blue Corner) */}
                <div className="grid grid-cols-2 gap-2.5 mb-3">
                    {/* Red Corner */}
                    <div className="bg-gradient-to-b from-red-950/60 to-black border-2 border-red-600 rounded-3xl p-3 shadow-xl flex flex-col justify-between relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-red-600"></div>
                        <div className="text-center">
                            <span className="text-[10px] font-black uppercase tracking-widest text-red-400">Canto Vermelho</span>
                            <h2 className="text-sm font-black text-white truncate mt-0.5">{homeName}</h2>
                        </div>

                        {/* Cartões dos Juízes */}
                        <div className="grid grid-cols-3 gap-1 my-2 text-center">
                            <div className="bg-stone-900 rounded-xl p-1.5 border border-stone-800">
                                <span className="text-[8px] text-stone-400 uppercase block">J1</span>
                                <span className="text-2xl font-black font-mono text-white">{totalHomeJ1}</span>
                            </div>
                            <div className="bg-stone-900 rounded-xl p-1.5 border border-stone-800">
                                <span className="text-[8px] text-stone-400 uppercase block">J2</span>
                                <span className="text-2xl font-black font-mono text-white">{totalHomeJ2}</span>
                            </div>
                            <div className="bg-stone-900 rounded-xl p-1.5 border border-stone-800">
                                <span className="text-[8px] text-stone-400 uppercase block">J3</span>
                                <span className="text-2xl font-black font-mono text-white">{totalHomeJ3}</span>
                            </div>
                        </div>

                        {/* 8 Armas - Golpes Efetivos */}
                        <div className="grid grid-cols-4 gap-1 text-center text-[9px] pt-1 border-t border-stone-800 text-stone-300">
                            <div>Chutes: <span className="font-bold text-orange-400">{strikes.home.kicks}</span></div>
                            <div>Joelhos: <span className="font-bold text-orange-400">{strikes.home.knees}</span></div>
                            <div>Cotovelos: <span className="font-bold text-orange-400">{strikes.home.elbows}</span></div>
                            <div>Clinch: <span className="font-bold text-orange-400">{strikes.home.clinches}</span></div>
                        </div>
                    </div>

                    {/* Blue Corner */}
                    <div className="bg-gradient-to-b from-blue-950/60 to-black border-2 border-blue-600 rounded-3xl p-3 shadow-xl flex flex-col justify-between relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-blue-600"></div>
                        <div className="text-center">
                            <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Canto Azul</span>
                            <h2 className="text-sm font-black text-white truncate mt-0.5">{awayName}</h2>
                        </div>

                        {/* Cartões dos Juízes */}
                        <div className="grid grid-cols-3 gap-1 my-2 text-center">
                            <div className="bg-stone-900 rounded-xl p-1.5 border border-stone-800">
                                <span className="text-[8px] text-stone-400 uppercase block">J1</span>
                                <span className="text-2xl font-black font-mono text-white">{totalAwayJ1}</span>
                            </div>
                            <div className="bg-stone-900 rounded-xl p-1.5 border border-stone-800">
                                <span className="text-[8px] text-stone-400 uppercase block">J2</span>
                                <span className="text-2xl font-black font-mono text-white">{totalAwayJ2}</span>
                            </div>
                            <div className="bg-stone-900 rounded-xl p-1.5 border border-stone-800">
                                <span className="text-[8px] text-stone-400 uppercase block">J3</span>
                                <span className="text-2xl font-black font-mono text-white">{totalAwayJ3}</span>
                            </div>
                        </div>

                        {/* 8 Armas - Golpes Efetivos */}
                        <div className="grid grid-cols-4 gap-1 text-center text-[9px] pt-1 border-t border-stone-800 text-stone-300">
                            <div>Chutes: <span className="font-bold text-blue-400">{strikes.away.kicks}</span></div>
                            <div>Joelhos: <span className="font-bold text-blue-400">{strikes.away.knees}</span></div>
                            <div>Cotovelos: <span className="font-bold text-blue-400">{strikes.away.elbows}</span></div>
                            <div>Clinch: <span className="font-bold text-blue-400">{strikes.away.clinches}</span></div>
                        </div>
                    </div>
                </div>

                {/* 8 Weapons Interactive Action Buttons (2-Column Mobile Grid) */}
                <div className="grid grid-cols-2 gap-2.5">
                    {(['home', 'away'] as const).map(team => {
                        const isHome = team === 'home';
                        const theme = isHome ? 'red' : 'blue';
                        return (
                            <div key={team} className="space-y-1.5">
                                {/* GOLPES MAIS VALIOSOS (Chute Médio & Joelho) */}
                                <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                        onClick={() => handleRegisterStrike(team, 'kicks')}
                                        disabled={finished}
                                        className="py-2.5 bg-orange-700 hover:bg-orange-600 active:scale-95 rounded-2xl text-[10px] sm:text-xs font-black uppercase text-white border-b-2 border-orange-950 transition"
                                    >
                                        🦵 Chute Médio / Teep
                                    </button>
                                    <button
                                        onClick={() => handleRegisterStrike(team, 'knees')}
                                        disabled={finished}
                                        className="py-2.5 bg-amber-700 hover:bg-amber-600 active:scale-95 rounded-2xl text-[10px] sm:text-xs font-black uppercase text-white border-b-2 border-amber-950 transition"
                                    >
                                        💥 Joelhada
                                    </button>
                                </div>

                                <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                        onClick={() => handleRegisterStrike(team, 'elbows')}
                                        disabled={finished}
                                        className="py-2 bg-stone-800 hover:bg-stone-700 active:scale-95 rounded-xl text-[10px] font-black uppercase text-stone-200 border border-stone-700 transition"
                                    >
                                        ⚡ Cotovelada
                                    </button>
                                    <button
                                        onClick={() => handleRegisterStrike(team, 'clinches')}
                                        disabled={finished}
                                        className="py-2 bg-stone-800 hover:bg-stone-700 active:scale-95 rounded-xl text-[10px] font-black uppercase text-stone-200 border border-stone-700 transition"
                                    >
                                        🤼 Clinch / Projeção
                                    </button>
                                </div>

                                {/* KNOCKDOWN */}
                                <button
                                    onClick={() => handleTriggerKnockdown(team)}
                                    disabled={finished || knockdownActive}
                                    className="w-full py-2.5 bg-gradient-to-r from-red-600 to-orange-600 active:scale-95 rounded-2xl font-black text-xs uppercase text-white border-b-4 border-red-950 shadow"
                                >
                                    🥊 Knockdown Sofrido (10s)
                                </button>

                                {/* CORTE POR COTOVELO (Parada Médica) */}
                                <button
                                    onClick={() => handleRegisterElbowCut(team)}
                                    disabled={finished}
                                    className="w-full py-1.5 bg-stone-900 hover:bg-stone-800 active:scale-95 rounded-xl font-bold text-[10px] text-red-400 border border-red-900/60 flex items-center justify-center gap-1"
                                >
                                    <Droplet size={11} /> Corte por Cotovelada
                                </button>
                            </div>
                        );
                    })}
                </div>

                {/* Scorecards Table */}
                <div className="mt-4 bg-stone-900/90 border border-stone-800 rounded-2xl p-3 shadow-lg">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-black uppercase text-orange-400">Papeleta dos Rounds ({roundScores.length} de {totalRounds})</span>
                        <button
                            onClick={() => setShowScoreModal(true)}
                            className="text-[10px] font-bold text-stone-300 hover:text-white"
                        >
                            + Lançar Papeleta
                        </button>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-center text-xs">
                            <thead>
                                <tr className="text-stone-500 text-[10px] uppercase border-b border-stone-800">
                                    <th className="py-1">Round</th>
                                    <th>Juiz 1 (V x A)</th>
                                    <th>Juiz 2 (V x A)</th>
                                    <th>Juiz 3 (V x A)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {roundScores.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="py-4 text-stone-600 text-xs italic">
                                            Nenhum round pontuado ainda.
                                        </td>
                                    </tr>
                                ) : (
                                    roundScores.map(r => (
                                        <tr key={r.round} className="border-b border-stone-800/50">
                                            <td className="py-1.5 font-bold text-orange-400">R{r.round}</td>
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

                {/* Action Bar */}
                <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-stone-800">
                    <span className="text-xs text-stone-400 truncate">{determineDecision()}</span>
                    <button
                        onClick={() => {
                            setFinishReason(determineDecision());
                            setShowFinishModal(true);
                        }}
                        className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-500 active:scale-95 rounded-xl text-xs font-black uppercase text-white shadow-lg transition"
                    >
                        <Flag size={14} /> Encerrar Combate
                    </button>
                </div>
            </div>

            {/* Scorecard Modal */}
            {showScoreModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-stone-900 border-2 border-orange-600 rounded-3xl p-5 w-full max-w-sm shadow-2xl animate-in zoom-in-95">
                        <div className="text-center mb-3">
                            <span className="text-[10px] font-black uppercase text-orange-400 tracking-widest">Papeleta Tailandesa (IFMA / WMC)</span>
                            <h3 className="text-base font-black text-white">Pontuar Round {currentRound}</h3>
                            <p className="text-[11px] text-stone-400">
                                Critérios: Dano real, chutes médios, joelhos, cotovelos e postura.
                            </p>
                        </div>

                        {/* 3 Judges Scoring */}
                        <div className="space-y-3 mb-4">
                            {[1, 2, 3].map(jNum => {
                                const jKey = `j${jNum}` as 'j1' | 'j2' | 'j3';
                                const curVal = editingJudgeScores[jKey];
                                return (
                                    <div key={jNum} className="bg-stone-950 p-2.5 rounded-2xl border border-stone-800">
                                        <span className="text-[10px] font-bold text-stone-400 uppercase block mb-1">Juiz Lateral {jNum}</span>
                                        <div className="flex items-center gap-2">
                                            <div className="flex-1 text-center">
                                                <span className="text-[9px] text-red-400 font-bold block truncate">{homeName}</span>
                                                <select
                                                    value={curVal.home}
                                                    onChange={e => setEditingJudgeScores(p => ({
                                                        ...p,
                                                        [jKey]: { ...p[jKey], home: parseInt(e.target.value) }
                                                    }))}
                                                    className="w-full bg-stone-900 border border-stone-700 rounded-lg p-1.5 text-center text-xs font-bold text-white"
                                                >
                                                    <option value={10}>10</option>
                                                    <option value={9}>9</option>
                                                    <option value={8}>8</option>
                                                    <option value={7}>7</option>
                                                </select>
                                            </div>
                                            <span className="font-bold text-stone-500 text-xs">x</span>
                                            <div className="flex-1 text-center">
                                                <span className="text-[9px] text-blue-400 font-bold block truncate">{awayName}</span>
                                                <select
                                                    value={curVal.away}
                                                    onChange={e => setEditingJudgeScores(p => ({
                                                        ...p,
                                                        [jKey]: { ...p[jKey], away: parseInt(e.target.value) }
                                                    }))}
                                                    className="w-full bg-stone-900 border border-stone-700 rounded-lg p-1.5 text-center text-xs font-bold text-white"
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
                                className="flex-1 py-2.5 bg-stone-800 hover:bg-stone-700 rounded-xl text-xs font-bold text-stone-300 transition"
                            >
                                Fechar
                            </button>
                            <button
                                onClick={handleSaveRoundScore}
                                className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-500 rounded-xl text-xs font-black uppercase text-white shadow-lg transition"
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
                    <div className="bg-stone-900 border-2 border-stone-700 rounded-3xl p-5 w-full max-w-sm shadow-2xl animate-in zoom-in-95">
                        <div className="text-center mb-3">
                            <Swords size={28} className="mx-auto text-orange-500 mb-1" />
                            <h3 className="text-base font-black text-white uppercase">Encerrar Combate de Muay Thai</h3>
                            <p className="text-xs text-stone-400 mt-1">{determineDecision()}</p>
                        </div>

                        <label className="text-[10px] font-black uppercase text-stone-400 mb-1 block">Forma Oficial de Vitória (IFMA/WMC):</label>
                        <select
                            value={finishReason}
                            onChange={e => setFinishReason(e.target.value)}
                            className="w-full bg-stone-950 border border-stone-700 rounded-xl p-2.5 text-xs text-white mb-4 focus:outline-none focus:border-orange-500"
                        >
                            <option value="Decisão Unânime dos Juízes">Decisão Unânime dos Juízes</option>
                            <option value="Decisão Majoritária dos Juízes">Decisão Majoritária dos Juízes</option>
                            <option value="Decisão Dividida dos Juízes">Decisão Dividida dos Juízes</option>
                            <option value="Nocaute (KO - Contagem de 10s)">Nocaute (KO - Contagem de 10s)</option>
                            <option value="TKO (3 Knockdowns no mesmo Round)">TKO (3 Knockdowns no mesmo Round)</option>
                            <option value="TKO (Interrupção Médica por Corte de Cotovelo)">TKO (Interrupção Médica por Corte)</option>
                            <option value="TKO (Interrupção do Árbitro por Superioridade)">TKO (Interrupção Árbitro - Falta de Defesa)</option>
                            <option value="Desistência do Córner (Toalha)">Desistência do Córner (Toalha)</option>
                            <option value="Desclassificação (DQ - Golpe Ilegal/Falta Grave)">Desclassificação (DQ)</option>
                            <option value="W.O. (Walkover)">W.O. (Walkover)</option>
                        </select>

                        <div className="flex gap-2">
                            <button
                                onClick={() => setShowFinishModal(false)}
                                className="flex-1 py-2.5 bg-stone-800 hover:bg-stone-700 rounded-xl text-xs font-bold text-stone-300 transition"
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
