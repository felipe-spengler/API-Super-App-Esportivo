import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft, Award, Clock, AlertOctagon, RefreshCw, Undo2,
    ShieldAlert, Swords, Flag, Settings
} from 'lucide-react';
import api from '../../services/api';
import { useOfflineResilience } from '../../hooks/useOfflineResilience';

type BjjEventType =
    | 'takedown'
    | 'guard_pass'
    | 'mount'
    | 'back_control'
    | 'knee_on_belly'
    | 'sweep'
    | 'advantage'
    | 'penalty'
    | 'submission';

interface RosterPlayer {
    id: number;
    name: string;
    number?: string;
}

export function SumulaJiuJitsu() {
    const { id } = useParams();
    const navigate = useNavigate();

    // Loading & Match Data
    const [loading, setLoading] = useState(true);
    const [matchData, setMatchData] = useState<any>(null);
    const [rosters, setRosters] = useState<{ home: RosterPlayer[]; away: RosterPlayer[] }>({ home: [], away: [] });
    const [serverTimerLoaded, setServerTimerLoaded] = useState(false);

    // Timer & Belt Configuration (IBJJF Official Rules)
    const [belt, setBelt] = useState<string>('Preta (10 min)');
    const [durationSeconds, setDurationSeconds] = useState(600); // Default 10 min
    const [time, setTime] = useState(600);
    const [isRunning, setIsRunning] = useState(false);
    const [finished, setFinished] = useState(false);
    const [showSettings, setShowSettings] = useState(false);

    // Scores
    const [points, setPoints] = useState({ home: 0, away: 0 });
    const [advantages, setAdvantages] = useState({ home: 0, away: 0 });
    const [penalties, setPenalties] = useState({ home: 0, away: 0 });
    const [events, setEvents] = useState<any[]>([]);

    // Modals
    const [showFinishModal, setShowFinishModal] = useState(false);
    const [showSubmissionModal, setShowSubmissionModal] = useState<{ open: boolean; team: 'home' | 'away' }>({ open: false, team: 'home' });
    const [submissionType, setSubmissionType] = useState('Armlock');
    const [customSubmission, setCustomSubmission] = useState('');
    const [finishReason, setFinishReason] = useState('Pontos no Tempo Regulamentar');

    const pointsMap: Record<string, number> = {
        mount: 4,
        back_control: 4,
        guard_pass: 3,
        takedown: 2,
        sweep: 2,
        knee_on_belly: 2,
    };

    const actionLabels: Record<string, string> = {
        mount: 'Montada (+4)',
        back_control: 'Costas c/ Ganchos (+4)',
        guard_pass: 'Passagem Guarda (+3)',
        takedown: 'Queda (+2)',
        sweep: 'Raspagem (+2)',
        knee_on_belly: 'Joelho Barriga (+2)',
        advantage: 'Vantagem (+1)',
        penalty: 'Punição',
        submission: 'Finalização',
    };

    const beltPresets = [
        { name: 'Branca (5 min)', seconds: 300 },
        { name: 'Azul (6 min)', seconds: 360 },
        { name: 'Roxa (7 min)', seconds: 420 },
        { name: 'Marrom (8 min)', seconds: 480 },
        { name: 'Preta (10 min)', seconds: 600 },
        { name: 'Juvenil / Master (5 min)', seconds: 300 },
        { name: 'Master 2+ (5 min)', seconds: 300 },
    ];

    // Resilience Shield
    const { isOnline, pendingCount, addToQueue, registerSystemEvent } = useOfflineResilience(id, 'JiuJitsu', async (action, data) => {
        let url = '';
        switch (action) {
            case 'event': url = `/admin/matches/${id}/events`; break;
            case 'finish': url = `/admin/matches/${id}/finish`; break;
            case 'patch_match': url = `/admin/matches/${id}`; return await api.patch(url, data);
        }
        if (url) return await api.post(url, data);
    });

    const stateRef = useRef({ time, isRunning, matchData, points, advantages, penalties, finished });
    useEffect(() => {
        stateRef.current = { time, isRunning, matchData, points, advantages, penalties, finished };
    }, [time, isRunning, matchData, points, advantages, penalties, finished]);

    // Web Audio Sound Generator (Buzzer)
    const playBuzzer = (freq = 440, duration = 0.5) => {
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

    const triggerHaptic = () => {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(40);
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
                        setTime(st.time !== undefined ? st.time : 600);
                        setIsRunning(st.isRunning || false);
                        if (st.belt) setBelt(st.belt);
                        if (st.durationSeconds) setDurationSeconds(st.durationSeconds);
                        setServerTimerLoaded(true);
                    }
                    if (data.rosters) setRosters(data.rosters);

                    const history = (data.details?.events || []).map((e: any) => ({
                        id: e.id,
                        type: e.type,
                        team: parseInt(e.team_id) === data.match.home_team_id ? 'home' : 'away',
                        time: e.minute,
                        player_name: e.player_name || actionLabels[e.type] || e.type,
                        value: e.value || 0,
                        metadata: e.metadata || {}
                    }));
                    setEvents(history);

                    // Reconstruct points from history
                    const homeP = history.filter((e: any) => e.team === 'home' && pointsMap[e.type]).reduce((acc: number, curr: any) => acc + (pointsMap[curr.type] || 0), 0);
                    const awayP = history.filter((e: any) => e.team === 'away' && pointsMap[e.type]).reduce((acc: number, curr: any) => acc + (pointsMap[curr.type] || 0), 0);
                    const homeA = history.filter((e: any) => e.team === 'home' && e.type === 'advantage').length;
                    const awayA = history.filter((e: any) => e.team === 'away' && e.type === 'advantage').length;
                    const homePen = history.filter((e: any) => e.team === 'home' && e.type === 'penalty').length;
                    const awayPen = history.filter((e: any) => e.team === 'away' && e.type === 'penalty').length;

                    // Penalty adjustments to opponent per IBJJF:
                    // 2nd pen: +1 advantage to opponent
                    // 3rd pen: +2 points to opponent
                    const homeExtraAdv = awayPen >= 2 ? 1 : 0;
                    const awayExtraAdv = homePen >= 2 ? 1 : 0;
                    const homeExtraPts = awayPen >= 3 ? 2 : 0;
                    const awayExtraPts = homePen >= 3 ? 2 : 0;

                    setPoints({ home: homeP + homeExtraPts, away: awayP + awayExtraPts });
                    setAdvantages({ home: homeA + homeExtraAdv, away: awayA + awayExtraAdv });
                    setPenalties({ home: homePen, away: awayPen });
                } else {
                    const st = data.match.match_details?.sync_timer;
                    if (st && st.updated_at > (stateRef.current.matchData?.match_details?.sync_timer?.updated_at || 0)) {
                        if (!stateRef.current.isRunning) setTime(st.time);
                    }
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

    // Timer Interval
    useEffect(() => {
        let interval: any = null;
        if (isRunning && time > 0) {
            if (matchData && (matchData.status === 'scheduled' || matchData.status === 'Agendado')) {
                registerSystemEvent('match_start', 'Luta de Jiu-Jitsu Iniciada!');
            }
            interval = setInterval(() => {
                setTime(t => {
                    if (t <= 1) {
                        setIsRunning(false);
                        setFinished(true);
                        playBuzzer(600, 1.2);
                        return 0;
                    }
                    return t - 1;
                });
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [isRunning, time, matchData]);

    // Periodic Server Sync
    useEffect(() => {
        if (!id || !isOnline || finished) return;
        const pingInterval = setInterval(async () => {
            const { time: t, isRunning: r, matchData: md } = stateRef.current;
            if (!md) return;
            try {
                addToQueue('patch_match', {
                    match_details: {
                        ...md.match_details,
                        sync_timer: { time: t, isRunning: r, belt, durationSeconds, updated_at: Date.now() }
                    }
                });
            } catch (e) { }
        }, 5000);
        return () => clearInterval(pingInterval);
    }, [id, isOnline, finished, belt, durationSeconds]);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const handleSelectBelt = (preset: typeof beltPresets[0]) => {
        setBelt(preset.name);
        setDurationSeconds(preset.seconds);
        setTime(preset.seconds);
        setIsRunning(false);
        setShowSettings(false);
    };

    // Register IBJJF Events
    const registerEvent = (team: 'home' | 'away', eventType: BjjEventType, customVal?: number, meta?: any) => {
        if (finished || !matchData) return;
        triggerHaptic();

        const opponent = team === 'home' ? 'away' : 'home';
        const teamId = team === 'home' ? matchData.home_team_id : matchData.away_team_id;
        const oppTeamId = team === 'home' ? matchData.away_team_id : matchData.home_team_id;
        const currentTime = formatTime(time);
        let pointsValue = pointsMap[eventType] || customVal || 0;

        if (eventType === 'submission') {
            setFinished(true);
            setIsRunning(false);
            playBuzzer(800, 1.0);
            const label = meta?.submission || 'Finalização';
            const newEv = {
                id: Date.now(),
                type: 'submission',
                team,
                time: currentTime,
                player_name: `Finalização (${label})`,
                value: 0,
                metadata: meta
            };
            setEvents(prev => [newEv, ...prev]);
            addToQueue('event', {
                event_type: 'submission',
                team_id: teamId,
                minute: currentTime,
                value: 0,
                metadata: { submission_technique: label }
            });
            return;
        }

        if (eventType === 'advantage') {
            setAdvantages(p => ({ ...p, [team]: p[team] + 1 }));
        } else if (eventType === 'penalty') {
            const nextPenCount = penalties[team] + 1;
            setPenalties(p => ({ ...p, [team]: nextPenCount }));

            // IBJJF Official Penalty Progression:
            // 1ª punição: Advertência (sem pontos)
            // 2ª punição: 1 vantagem para o oponente
            // 3ª punição: 2 pontos para o oponente
            // 4ª punição: Desclassificação (DQ)
            if (nextPenCount === 2) {
                setAdvantages(p => ({ ...p, [opponent]: p[opponent] + 1 }));
                addToQueue('event', {
                    event_type: 'advantage',
                    team_id: oppTeamId,
                    minute: currentTime,
                    value: 0,
                    metadata: { reason: 'IBJJF: 2ª Punição do oponente concedeu 1 vantagem' }
                });
            } else if (nextPenCount === 3) {
                setPoints(p => ({ ...p, [opponent]: p[opponent] + 2 }));
                addToQueue('event', {
                    event_type: 'penalty',
                    team_id: oppTeamId,
                    minute: currentTime,
                    value: 2,
                    metadata: { reason: 'IBJJF: 3ª Punição do oponente concedeu 2 pontos' }
                });
            } else if (nextPenCount >= 4) {
                setFinished(true);
                setIsRunning(false);
                playBuzzer(400, 1.5);
                alert(`⚠️ 4ª PUNIÇÃO! Atleta desclassificado por acúmulo de faltas conforme regra IBJJF.`);
            }
        } else {
            setPoints(p => ({ ...p, [team]: p[team] + pointsValue }));
            setMatchData((p: any) => ({
                ...p,
                scoreHome: team === 'home' ? points.home + pointsValue : p.scoreHome,
                scoreAway: team === 'away' ? points.away + pointsValue : p.scoreAway
            }));
        }

        const newEv = {
            id: Date.now(),
            type: eventType,
            team,
            time: currentTime,
            player_name: actionLabels[eventType] || eventType,
            value: pointsValue,
            metadata: meta
        };
        setEvents(prev => [newEv, ...prev]);

        addToQueue('event', {
            event_type: eventType,
            team_id: teamId,
            minute: currentTime,
            value: pointsValue,
            metadata: meta
        });
    };

    // Undo Last Action
    const handleUndo = () => {
        if (events.length === 0) return;
        const lastEv = events[0];
        const team = lastEv.team;
        const opp = team === 'home' ? 'away' : 'home';

        if (lastEv.type === 'advantage') {
            setAdvantages(p => ({ ...p, [team]: Math.max(0, p[team] - 1) }));
        } else if (lastEv.type === 'penalty') {
            const currentPen = penalties[team];
            setPenalties(p => ({ ...p, [team]: Math.max(0, p[team] - 1) }));
            if (currentPen === 2) {
                setAdvantages(p => ({ ...p, [opp]: Math.max(0, p[opp] - 1) }));
            } else if (currentPen === 3) {
                setPoints(p => ({ ...p, [opp]: Math.max(0, p[opp] - 2) }));
            }
        } else if (pointsMap[lastEv.type]) {
            const val = pointsMap[lastEv.type];
            setPoints(p => ({ ...p, [team]: Math.max(0, p[team] - val) }));
        }

        setEvents(prev => prev.slice(1));
    };

    // Finish Match
    const handleConfirmFinish = async () => {
        registerSystemEvent('match_end', `Luta encerrada por: ${finishReason}`);
        await addToQueue('finish', {
            home_score: points.home,
            away_score: points.away,
            match_details: {
                ...matchData?.match_details,
                advantages,
                penalties,
                belt,
                finish_reason: finishReason,
                final_time: formatTime(time)
            }
        });
        navigate(-1);
    };

    const determineWinnerAdvise = () => {
        if (points.home > points.away) return `${matchData?.home_team?.name} vence por Pontos (${points.home} x ${points.away})`;
        if (points.away > points.home) return `${matchData?.away_team?.name} vence por Pontos (${points.away} x ${points.home})`;
        if (advantages.home > advantages.away) return `${matchData?.home_team?.name} vence por Vantagens (${advantages.home} x ${advantages.away})`;
        if (advantages.away > advantages.home) return `${matchData?.away_team?.name} vence por Vantagens (${advantages.away} x ${advantages.home})`;
        if (penalties.home < penalties.away) return `${matchData?.home_team?.name} vence por Menor Punição (${penalties.home} x ${penalties.away})`;
        if (penalties.away < penalties.home) return `${matchData?.away_team?.name} vence por Menor Punição (${penalties.away} x ${penalties.home})`;
        return 'Empate total! Decisão por Árbitro Central / Júri (Hantei)';
    };

    if (loading || !matchData) {
        return (
            <div className="min-h-screen bg-neutral-950 flex flex-col items-center justify-center text-white p-4">
                <RefreshCw size={36} className="animate-spin text-amber-500 mb-3" />
                <span className="font-bold text-sm tracking-widest uppercase">Carregando Súmula de Jiu-Jitsu...</span>
            </div>
        );
    }

    const homeName = matchData.home_team?.name || 'Atleta Branca / Faixa 1';
    const awayName = matchData.away_team?.name || 'Atleta Azul / Faixa 2';

    return (
        <div className="min-h-screen bg-stone-950 text-white font-sans pb-28 select-none">
            {/* Offline Shield Banner */}
            {!isOnline && (
                <div className="fixed top-0 left-0 w-full bg-red-600 text-white text-[10px] font-black py-1 px-3 z-50 flex items-center justify-between shadow-lg">
                    <div className="flex items-center gap-1.5"><AlertOctagon size={13} className="animate-pulse" /> MODO OFFLINE ATIVO</div>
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
            <div className="bg-gradient-to-r from-stone-900 via-neutral-900 to-stone-900 border-b border-stone-800 px-3 py-2.5 sticky top-0 z-40 flex items-center justify-between shadow-xl">
                <button onClick={() => navigate(-1)} className="p-2 bg-stone-800/80 hover:bg-stone-700 active:scale-95 rounded-xl transition border border-stone-700/50">
                    <ArrowLeft size={18} />
                </button>
                <div className="text-center">
                    <div className="flex items-center justify-center gap-1.5">
                        <Award size={15} className="text-amber-400" />
                        <span className="text-xs font-black tracking-wider uppercase bg-gradient-to-r from-amber-400 to-yellow-200 bg-clip-text text-transparent">
                            Jiu-Jitsu (IBJJF / CBJJ)
                        </span>
                    </div>
                    <span className="text-[10px] font-semibold text-stone-400">{belt}</span>
                </div>
                <button
                    onClick={() => setShowSettings(!showSettings)}
                    className="p-2 bg-stone-800/80 hover:bg-stone-700 active:scale-95 rounded-xl transition border border-stone-700/50 text-stone-300"
                    title="Configurações de Faixa e Tempo"
                >
                    <Settings size={18} />
                </button>
            </div>

            {/* Settings Drawer (Belt & Time Presets) */}
            {showSettings && (
                <div className="bg-stone-900/95 border-b border-amber-600/40 p-3 mx-2 my-2 rounded-2xl shadow-2xl backdrop-blur animate-in fade-in slide-in-from-top-2">
                    <div className="text-xs font-black text-amber-400 uppercase mb-2 flex items-center gap-1.5">
                        <Settings size={13} /> Selecione a Faixa / Tempo Regulamentar
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {beltPresets.map((b, i) => (
                            <button
                                key={i}
                                onClick={() => handleSelectBelt(b)}
                                className={`text-[11px] font-bold py-2 px-2.5 rounded-xl border transition text-left ${belt === b.name
                                    ? 'bg-amber-600 text-white border-amber-400 shadow-md'
                                    : 'bg-stone-800/70 text-stone-300 border-stone-700 hover:bg-stone-800'
                                    }`}
                            >
                                {b.name}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Scoreboard & Timer Hero Section */}
            <div className="p-3 max-w-4xl mx-auto">
                {/* Timer Box */}
                <div className="bg-gradient-to-b from-stone-900 to-black border-2 border-stone-800 rounded-3xl p-3 mb-3 shadow-2xl flex flex-col items-center">
                    <div className="flex items-center gap-3 w-full justify-between px-2 mb-1">
                        <span className="text-[10px] font-bold tracking-widest uppercase text-stone-500">Cronômetro de Luta</span>
                        {finished && <span className="text-[10px] font-black uppercase text-red-400 animate-pulse">Luta Encerrada</span>}
                    </div>

                    <div className={`text-6xl sm:text-7xl font-black font-mono tracking-tight my-1 ${time <= 60 && time > 0 ? 'text-red-500 animate-pulse' : time === 0 ? 'text-red-600' : 'text-amber-400'}`}>
                        {formatTime(time)}
                    </div>

                    <div className="flex items-center gap-2 mt-2 w-full max-w-xs">
                        <button
                            onClick={() => { triggerHaptic(); setIsRunning(!isRunning); }}
                            disabled={finished}
                            className={`flex-1 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition ${isRunning ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                }`}
                        >
                            {isRunning ? 'Pausar (Mate)' : 'Iniciar (Hajime)'}
                        </button>
                        <button
                            onClick={() => { setTime(durationSeconds); setIsRunning(false); setFinished(false); }}
                            className="px-3.5 py-2.5 bg-stone-800 hover:bg-stone-700 active:scale-95 rounded-2xl text-stone-300 border border-stone-700 transition"
                            title="Reiniciar Tempo"
                        >
                            <RefreshCw size={15} />
                        </button>
                    </div>
                </div>

                {/* Fighters Heads-Up Score Display */}
                <div className="grid grid-cols-2 gap-2.5 mb-3">
                    {/* Home (Atleta 1) */}
                    <div className="bg-gradient-to-b from-blue-950/40 via-stone-900 to-black border-2 border-blue-600/40 rounded-3xl p-3 shadow-xl flex flex-col justify-between relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1 bg-blue-500"></div>
                        <div className="text-center">
                            <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Atleta 1</span>
                            <h2 className="text-sm font-black text-white truncate mt-0.5">{homeName}</h2>
                        </div>
                        <div className="text-center my-1.5">
                            <div className="text-6xl sm:text-7xl font-black font-mono text-white tracking-tighter drop-shadow-md">
                                {points.home}
                            </div>
                            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Pontos</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-stone-800 text-center">
                            <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl py-1 px-1">
                                <span className="text-[9px] font-black text-emerald-400 uppercase block">Vantagens</span>
                                <span className="text-lg font-black text-emerald-300 font-mono">{advantages.home}</span>
                            </div>
                            <div className="bg-red-950/40 border border-red-500/30 rounded-xl py-1 px-1">
                                <span className="text-[9px] font-black text-red-400 uppercase block">Punições</span>
                                <span className="text-lg font-black text-red-300 font-mono">{penalties.home}/4</span>
                            </div>
                        </div>
                    </div>

                    {/* Away (Atleta 2) */}
                    <div className="bg-gradient-to-b from-amber-950/40 via-stone-900 to-black border-2 border-amber-600/40 rounded-3xl p-3 shadow-xl flex flex-col justify-between relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1 bg-amber-500"></div>
                        <div className="text-center">
                            <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">Atleta 2</span>
                            <h2 className="text-sm font-black text-white truncate mt-0.5">{awayName}</h2>
                        </div>
                        <div className="text-center my-1.5">
                            <div className="text-6xl sm:text-7xl font-black font-mono text-white tracking-tighter drop-shadow-md">
                                {points.away}
                            </div>
                            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Pontos</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-stone-800 text-center">
                            <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl py-1 px-1">
                                <span className="text-[9px] font-black text-emerald-400 uppercase block">Vantagens</span>
                                <span className="text-lg font-black text-emerald-300 font-mono">{advantages.away}</span>
                            </div>
                            <div className="bg-red-950/40 border border-red-500/30 rounded-xl py-1 px-1">
                                <span className="text-[9px] font-black text-red-400 uppercase block">Punições</span>
                                <span className="text-lg font-black text-red-300 font-mono">{penalties.away}/4</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Score Action Buttons (Mobile-First 2-Column Split) */}
                <div className="grid grid-cols-2 gap-2.5">
                    {(['home', 'away'] as const).map(team => {
                        const isHome = team === 'home';
                        const themeColor = isHome ? 'blue' : 'amber';
                        return (
                            <div key={team} className="space-y-1.5">
                                {/* 4 PONTOS */}
                                <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                        onClick={() => registerEvent(team, 'mount')}
                                        disabled={finished}
                                        className={`py-2.5 px-1 bg-${themeColor}-700 hover:bg-${themeColor}-600 active:scale-95 rounded-2xl text-[10px] sm:text-xs font-black uppercase tracking-tight text-white border-b-4 border-${themeColor}-900 shadow transition`}
                                    >
                                        Montada<br /><span className="text-[9px] opacity-80">+4 pts</span>
                                    </button>
                                    <button
                                        onClick={() => registerEvent(team, 'back_control')}
                                        disabled={finished}
                                        className={`py-2.5 px-1 bg-${themeColor}-700 hover:bg-${themeColor}-600 active:scale-95 rounded-2xl text-[10px] sm:text-xs font-black uppercase tracking-tight text-white border-b-4 border-${themeColor}-900 shadow transition`}
                                    >
                                        Costas<br /><span className="text-[9px] opacity-80">+4 pts</span>
                                    </button>
                                </div>

                                {/* 3 PONTOS */}
                                <button
                                    onClick={() => registerEvent(team, 'guard_pass')}
                                    disabled={finished}
                                    className={`w-full py-2.5 bg-indigo-700 hover:bg-indigo-600 active:scale-95 rounded-2xl text-[11px] sm:text-xs font-black uppercase tracking-tight text-white border-b-4 border-indigo-950 shadow transition`}
                                >
                                    Passagem Guarda (+3 pts)
                                </button>

                                {/* 2 PONTOS */}
                                <div className="grid grid-cols-3 gap-1">
                                    <button
                                        onClick={() => registerEvent(team, 'takedown')}
                                        disabled={finished}
                                        className="py-2 bg-stone-800 hover:bg-stone-700 active:scale-95 rounded-xl text-[10px] font-black uppercase text-stone-200 border-b-2 border-stone-950 transition"
                                    >
                                        Queda<br />+2
                                    </button>
                                    <button
                                        onClick={() => registerEvent(team, 'sweep')}
                                        disabled={finished}
                                        className="py-2 bg-stone-800 hover:bg-stone-700 active:scale-95 rounded-xl text-[10px] font-black uppercase text-stone-200 border-b-2 border-stone-950 transition"
                                    >
                                        Raspada<br />+2
                                    </button>
                                    <button
                                        onClick={() => registerEvent(team, 'knee_on_belly')}
                                        disabled={finished}
                                        className="py-2 bg-stone-800 hover:bg-stone-700 active:scale-95 rounded-xl text-[10px] font-black uppercase text-stone-200 border-b-2 border-stone-950 transition"
                                    >
                                        Joelho<br />+2
                                    </button>
                                </div>

                                {/* VANTAGEM & PUNIÇÃO */}
                                <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                        onClick={() => registerEvent(team, 'advantage')}
                                        disabled={finished}
                                        className="py-2 bg-emerald-800 hover:bg-emerald-700 active:scale-95 rounded-2xl text-[10px] font-black uppercase text-emerald-100 border-b-2 border-emerald-950 transition"
                                    >
                                        + Vantagem
                                    </button>
                                    <button
                                        onClick={() => registerEvent(team, 'penalty')}
                                        disabled={finished}
                                        className="py-2 bg-rose-900 hover:bg-rose-800 active:scale-95 rounded-2xl text-[10px] font-black uppercase text-rose-100 border-b-2 border-rose-950 transition flex items-center justify-center gap-1"
                                    >
                                        <ShieldAlert size={12} /> + Punição
                                    </button>
                                </div>

                                {/* FINALIZAÇÃO */}
                                <button
                                    onClick={() => setShowSubmissionModal({ open: true, team })}
                                    disabled={finished}
                                    className="w-full py-3 bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-500 hover:to-orange-600 active:scale-95 rounded-2xl font-black text-xs uppercase tracking-wider text-white border-b-4 border-orange-950 shadow-lg transition mt-1"
                                >
                                    🔒 Finalização
                                </button>
                            </div>
                        );
                    })}
                </div>

                {/* Action Bar (Undo & Finish) */}
                <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-stone-800">
                    <button
                        onClick={handleUndo}
                        disabled={events.length === 0}
                        className="flex items-center gap-1.5 px-3 py-2 bg-stone-900 hover:bg-stone-800 disabled:opacity-40 active:scale-95 rounded-xl text-xs font-bold text-stone-300 border border-stone-700 transition"
                    >
                        <Undo2 size={14} /> Desfazer Lance
                    </button>

                    <button
                        onClick={() => {
                            setFinishReason(determineWinnerAdvise());
                            setShowFinishModal(true);
                        }}
                        className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-500 active:scale-95 rounded-xl text-xs font-black uppercase text-white shadow-lg transition"
                    >
                        <Flag size={14} /> Encerrar Luta
                    </button>
                </div>

                {/* Timeline / Events Stream */}
                <div className="mt-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-black uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                            <Clock size={13} /> Súmula Oficial de Lances ({events.length})
                        </span>
                        <span className="text-[10px] text-stone-500">Mais recentes primeiro</span>
                    </div>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        {events.length === 0 ? (
                            <div className="text-center py-6 text-stone-600 text-xs italic bg-stone-900/50 rounded-2xl border border-stone-800/80">
                                Nenhum ponto ou vantagem registrado ainda.
                            </div>
                        ) : (
                            events.map(ev => {
                                const isHome = ev.team === 'home';
                                return (
                                    <div
                                        key={ev.id}
                                        className="bg-stone-900/90 border border-stone-800 rounded-xl p-2.5 flex items-center justify-between text-xs shadow-sm"
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono font-bold text-[11px] text-amber-400 w-11">{ev.time}</span>
                                            <span className={`w-2 h-2 rounded-full ${isHome ? 'bg-blue-500' : 'bg-amber-500'}`}></span>
                                            <span className="font-bold text-stone-200">{ev.player_name}</span>
                                        </div>
                                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${isHome ? 'bg-blue-950 text-blue-300 border border-blue-800/50' : 'bg-amber-950 text-amber-300 border border-amber-800/50'}`}>
                                            {isHome ? homeName : awayName}
                                        </span>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>

            {/* Submission Modal */}
            {showSubmissionModal.open && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-stone-900 border-2 border-amber-600 rounded-3xl p-5 w-full max-w-sm shadow-2xl animate-in zoom-in-95">
                        <div className="text-center mb-3">
                            <span className="text-[10px] font-black uppercase text-amber-400 tracking-widest">Vitória Imediata</span>
                            <h3 className="text-lg font-black text-white">Declarar Finalização (Submissão)</h3>
                            <p className="text-xs text-stone-400 mt-0.5">
                                Vencedor: <span className="font-bold text-white">{showSubmissionModal.team === 'home' ? homeName : awayName}</span>
                            </p>
                        </div>

                        <div className="space-y-1.5 mb-4 max-h-48 overflow-y-auto">
                            {['Armlock (Chave de Braço)', 'Mata-Leão', 'Triângulo', 'Kimura', 'Americana', 'Guilhotina', 'Estrangulamento Cruzado', 'Chave de Calcanhar / Pé', 'Omoplata', 'Ezequiel'].map(tech => (
                                <button
                                    key={tech}
                                    onClick={() => setSubmissionType(tech)}
                                    className={`w-full py-2 px-3 rounded-xl text-xs font-bold text-left border transition ${submissionType === tech ? 'bg-amber-600 text-white border-amber-400' : 'bg-stone-800 text-stone-300 border-stone-700 hover:bg-stone-700'}`}
                                >
                                    {tech}
                                </button>
                            ))}
                        </div>

                        <input
                            type="text"
                            placeholder="Ou digite outra finalização..."
                            value={customSubmission}
                            onChange={e => setCustomSubmission(e.target.value)}
                            className="w-full bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs text-white mb-4 focus:outline-none focus:border-amber-500"
                        />

                        <div className="flex gap-2">
                            <button
                                onClick={() => setShowSubmissionModal({ open: false, team: 'home' })}
                                className="flex-1 py-2.5 bg-stone-800 hover:bg-stone-700 rounded-xl text-xs font-bold text-stone-300 transition"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={() => {
                                    const finalTech = customSubmission.trim() || submissionType;
                                    registerEvent(showSubmissionModal.team, 'submission', 0, { submission: finalTech });
                                    setShowSubmissionModal({ open: false, team: 'home' });
                                }}
                                className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-500 rounded-xl text-xs font-black uppercase text-white shadow-lg transition"
                            >
                                Confirmar Vitória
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
                            <Swords size={28} className="mx-auto text-amber-400 mb-1" />
                            <h3 className="text-base font-black text-white uppercase">Encerrar Súmula da Luta</h3>
                            <p className="text-xs text-stone-400 mt-1">{determineWinnerAdvise()}</p>
                        </div>

                        <div className="bg-stone-950/80 rounded-2xl p-3 border border-stone-800 mb-3 text-xs space-y-1.5">
                            <div className="flex justify-between font-bold text-stone-300">
                                <span>{homeName}:</span>
                                <span>{points.home} pts | {advantages.home} vant | {penalties.home} pen</span>
                            </div>
                            <div className="flex justify-between font-bold text-stone-300">
                                <span>{awayName}:</span>
                                <span>{points.away} pts | {advantages.away} vant | {penalties.away} pen</span>
                            </div>
                        </div>

                        <label className="text-[10px] font-black uppercase text-stone-400 mb-1 block">Motivo / Decisão do Encerramento:</label>
                        <select
                            value={finishReason}
                            onChange={e => setFinishReason(e.target.value)}
                            className="w-full bg-stone-950 border border-stone-700 rounded-xl p-2.5 text-xs text-white mb-4 focus:outline-none focus:border-amber-500"
                        >
                            <option value="Pontos no Tempo Regulamentar">Pontos no Tempo Regulamentar</option>
                            <option value="Vantagens (Desempate)">Vantagens (Desempate)</option>
                            <option value="Menor Número de Punições">Menor Número de Punições</option>
                            <option value="Decisão Arbitral (Hantei)">Decisão Arbitral (Hantei)</option>
                            <option value="Finalização (Submissão)">Finalização (Submissão)</option>
                            <option value="Desclassificação (4 Punições)">Desclassificação (4 Punições)</option>
                            <option value="Desclassificação Direta (Golpe Ilegal)">Desclassificação Direta (Golpe Ilegal)</option>
                            <option value="Interrupção Médica / Lesão">Interrupção Médica / Lesão</option>
                            <option value="W.O. (Não comparecimento)">W.O. (Não comparecimento)</option>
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
