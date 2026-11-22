import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft, Award, Clock, AlertOctagon, RefreshCw, Undo2,
    ShieldAlert, Swords, Flag, Settings, Play, Pause, Flame
} from 'lucide-react';
import api from '../../services/api';
import { useOfflineResilience } from '../../hooks/useOfflineResilience';

type JudoEventType =
    | 'ippon'
    | 'wazaari'
    | 'yuko'
    | 'shido'
    | 'hansoku_make'
    | 'osaekomi_start'
    | 'osaekomi_stop'
    | 'golden_score';

export function SumulaJudo() {
    const { id } = useParams();
    const navigate = useNavigate();

    // Loading & Match Data
    const [loading, setLoading] = useState(true);
    const [matchData, setMatchData] = useState<any>(null);
    const [serverTimerLoaded, setServerTimerLoaded] = useState(false);

    // Regular Match Timer (Default 4 min = 240s)
    const [durationSeconds, setDurationSeconds] = useState(240);
    const [time, setTime] = useState(240);
    const [isRunning, setIsRunning] = useState(false);
    const [isGoldenScore, setIsGoldenScore] = useState(false);
    const [goldenScoreTime, setGoldenScoreTime] = useState(0);
    const [finished, setFinished] = useState(false);
    const [showSettings, setShowSettings] = useState(false);

    // Osae-komi (Immobilization) Timer
    const [osaekomiActive, setOsaekomiActive] = useState(false);
    const [osaekomiTeam, setOsaekomiTeam] = useState<'home' | 'away' | null>(null);
    const [osaekomiSeconds, setOsaekomiSeconds] = useState(0);

    // Scores (FIJ / CBJ Rules)
    const [ippon, setIppon] = useState({ home: 0, away: 0 }); // 0 or 1
    const [wazaari, setWazaari] = useState({ home: 0, away: 0 }); // 0, 1, 2
    const [yuko, setYuko] = useState({ home: 0, away: 0 }); // 0, 1, 2...
    const [shido, setShido] = useState({ home: 0, away: 0 }); // 0, 1, 2, 3
    const [events, setEvents] = useState<any[]>([]);

    // Modals
    const [showFinishModal, setShowFinishModal] = useState(false);
    const [finishReason, setFinishReason] = useState('Ippon');

    // Resilience Shield
    const { isOnline, pendingCount, addToQueue, registerSystemEvent } = useOfflineResilience(id, 'Judo', async (action, data) => {
        let url = '';
        switch (action) {
            case 'event': url = `/admin/matches/${id}/events`; break;
            case 'finish': url = `/admin/matches/${id}/finish`; break;
            case 'patch_match': url = `/admin/matches/${id}`; return await api.patch(url, data);
        }
        if (url) return await api.post(url, data);
    });

    const stateRef = useRef({ time, isRunning, matchData, ippon, wazaari, yuko, shido, isGoldenScore, finished });
    useEffect(() => {
        stateRef.current = { time, isRunning, matchData, ippon, wazaari, yuko, shido, isGoldenScore, finished };
    }, [time, isRunning, matchData, ippon, wazaari, yuko, shido, isGoldenScore, finished]);

    // Audio Beeper
    const playBeep = (freq = 520, duration = 0.4) => {
        try {
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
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
                        setTime(st.time !== undefined ? st.time : 240);
                        setIsRunning(st.isRunning || false);
                        setIsGoldenScore(st.isGoldenScore || false);
                        setGoldenScoreTime(st.goldenScoreTime || 0);
                        if (st.durationSeconds) setDurationSeconds(st.durationSeconds);
                        setServerTimerLoaded(true);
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

                    // Recalculate states from events
                    let hIppon = 0, aIppon = 0;
                    let hWaza = 0, aWaza = 0;
                    let hYuko = 0, aYuko = 0;
                    let hShido = 0, aShido = 0;

                    history.forEach((e: any) => {
                        if (e.type === 'ippon') {
                            if (e.team === 'home') hIppon = 1; else aIppon = 1;
                        } else if (e.type === 'wazaari') {
                            if (e.team === 'home') hWaza += 1; else aWaza += 1;
                        } else if (e.type === 'yuko') {
                            if (e.team === 'home') hYuko += 1; else aYuko += 1;
                        } else if (e.type === 'shido') {
                            if (e.team === 'home') hShido += 1; else aShido += 1;
                        } else if (e.type === 'hansoku_make') {
                            if (e.team === 'home') hShido = 3; else aShido = 3;
                        }
                    });

                    setIppon({ home: hIppon, away: aIppon });
                    setWazaari({ home: hWaza, away: aWaza });
                    setYuko({ home: hYuko, away: aYuko });
                    setShido({ home: hShido, away: aShido });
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

    // Regular Match Timer & Golden Score Timer
    useEffect(() => {
        let interval: any = null;
        if (isRunning && !finished) {
            interval = setInterval(() => {
                if (isGoldenScore) {
                    setGoldenScoreTime(t => t + 1);
                } else {
                    setTime(t => {
                        if (t <= 1) {
                            setIsRunning(false);
                            playBeep(440, 1.0);
                            // Check if tied for Golden Score
                            const hPoints = (ippon.home * 100) + (wazaari.home * 10) + yuko.home;
                            const aPoints = (ippon.away * 100) + (wazaari.away * 10) + yuko.away;
                            if (hPoints === aPoints) {
                                triggerHaptic(80);
                            }
                            return 0;
                        }
                        return t - 1;
                    });
                }
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [isRunning, finished, isGoldenScore, ippon, wazaari, yuko]);

    // Osae-komi (Immobilization) Timer
    useEffect(() => {
        let interval: any = null;
        if (osaekomiActive && !finished && osaekomiTeam) {
            interval = setInterval(() => {
                setOsaekomiSeconds(s => {
                    const next = s + 1;
                    // 20 seconds = Ippon! (Immediate Victory)
                    if (next >= 20) {
                        setOsaekomiActive(false);
                        playBeep(880, 1.2);
                        registerScore(osaekomiTeam, 'ippon', 'Osaekomi (Imobilização 20s)');
                        return 20;
                    }
                    return next;
                });
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [osaekomiActive, finished, osaekomiTeam]);

    // Server Sync
    useEffect(() => {
        if (!id || !isOnline || finished) return;
        const pingInterval = setInterval(async () => {
            const { time: t, isRunning: r, matchData: md } = stateRef.current;
            if (!md) return;
            try {
                addToQueue('patch_match', {
                    match_details: {
                        ...md.match_details,
                        sync_timer: {
                            time: t,
                            isRunning: r,
                            isGoldenScore,
                            goldenScoreTime,
                            durationSeconds,
                            updated_at: Date.now()
                        }
                    }
                });
            } catch (e) { }
        }, 5000);
        return () => clearInterval(pingInterval);
    }, [id, isOnline, finished, isGoldenScore, goldenScoreTime, durationSeconds]);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const currentTimeString = isGoldenScore ? `GS +${formatTime(goldenScoreTime)}` : formatTime(time);

    // Register Judo Score
    const registerScore = (team: 'home' | 'away', type: 'ippon' | 'wazaari' | 'yuko', reasonLabel?: string) => {
        if (finished || !matchData) return;
        triggerHaptic();

        const teamId = team === 'home' ? matchData.home_team_id : matchData.away_team_id;
        const oppTeam = team === 'home' ? 'away' : 'home';

        let eventLabel = '';

        if (type === 'ippon') {
            setIppon(p => ({ ...p, [team]: 1 }));
            setFinished(true);
            setIsRunning(false);
            if (osaekomiActive) setOsaekomiActive(false);
            playBeep(880, 1.5);
            eventLabel = reasonLabel || 'Ippon (Vitória Imediata)';
            setFinishReason(`Ippon (${reasonLabel || 'Golpe Perfeito'})`);
        } else if (type === 'wazaari') {
            const nextWaza = wazaari[team] + 1;
            setWazaari(p => ({ ...p, [team]: nextWaza }));
            eventLabel = reasonLabel || 'Waza-ari (Meio Ponto)';

            // Two Waza-aris = Waza-ari Awasete Ippon!
            if (nextWaza >= 2) {
                setFinished(true);
                setIsRunning(false);
                if (osaekomiActive) setOsaekomiActive(false);
                playBeep(880, 1.5);
                eventLabel = 'Waza-ari Awasete Ippon! (Dois Waza-aris)';
                setFinishReason('Waza-ari Awasete Ippon (2 Waza-aris)');
            } else if (isGoldenScore) {
                // In Golden Score, first score wins immediately!
                setFinished(true);
                setIsRunning(false);
                playBeep(880, 1.5);
                setFinishReason('Golden Score (Waza-ari)');
            }
        } else if (type === 'yuko') {
            const nextYuko = yuko[team] + 1;
            setYuko(p => ({ ...p, [team]: nextYuko }));
            eventLabel = reasonLabel || 'Yuko (Pontuação Menor)';

            if (isGoldenScore) {
                setFinished(true);
                setIsRunning(false);
                playBeep(880, 1.5);
                setFinishReason('Golden Score (Yuko)');
            }
        }

        const newEv = {
            id: Date.now(),
            type,
            team,
            time: currentTimeString,
            player_name: eventLabel,
            value: type === 'ippon' ? 100 : type === 'wazaari' ? 10 : 1
        };
        setEvents(prev => [newEv, ...prev]);

        addToQueue('event', {
            event_type: type,
            team_id: teamId,
            minute: currentTimeString,
            value: newEv.value,
            metadata: { label: eventLabel }
        });
    };

    // Register Judo Penalties (Shido / Hansoku-make)
    const registerPenalty = (team: 'home' | 'away', isDirectHansoku = false) => {
        if (finished || !matchData) return;
        triggerHaptic(60);

        const teamId = team === 'home' ? matchData.home_team_id : matchData.away_team_id;
        const oppTeam = team === 'home' ? 'away' : 'home';

        if (isDirectHansoku) {
            setShido(p => ({ ...p, [team]: 3 }));
            setFinished(true);
            setIsRunning(false);
            if (osaekomiActive) setOsaekomiActive(false);
            playBeep(300, 1.2);

            const ev = {
                id: Date.now(),
                type: 'hansoku_make',
                team,
                time: currentTimeString,
                player_name: 'Hansoku-make Direto (Desclassificação Falta Grave)',
                value: 0
            };
            setEvents(prev => [ev, ...prev]);
            setFinishReason(`Hansoku-make Direto (Falta Grave)`);
            addToQueue('event', {
                event_type: 'hansoku_make',
                team_id: teamId,
                minute: currentTimeString,
                value: 0,
                metadata: { reason: 'Desclassificação direta por conduta grave/perigosa' }
            });
            return;
        }

        const nextShido = shido[team] + 1;
        setShido(p => ({ ...p, [team]: nextShido }));

        let label = `Shido ${nextShido}`;
        if (nextShido >= 3) {
            setFinished(true);
            setIsRunning(false);
            if (osaekomiActive) setOsaekomiActive(false);
            playBeep(300, 1.5);
            label = '3º Shido -> Hansoku-make (Desclassificação)!';
            setFinishReason(`Hansoku-make (3 Shidos)`);
        }

        const ev = {
            id: Date.now(),
            type: nextShido >= 3 ? 'hansoku_make' : 'shido',
            team,
            time: currentTimeString,
            player_name: label,
            value: 0
        };
        setEvents(prev => [ev, ...prev]);

        addToQueue('event', {
            event_type: nextShido >= 3 ? 'hansoku_make' : 'shido',
            team_id: teamId,
            minute: currentTimeString,
            value: 0,
            metadata: { shido_count: nextShido }
        });
    };

    // Osae-komi Actions
    const handleStartOsaekomi = (team: 'home' | 'away') => {
        triggerHaptic();
        setOsaekomiTeam(team);
        setOsaekomiSeconds(0);
        setOsaekomiActive(true);
        if (!isRunning) setIsRunning(true); // Hajime clock runs during osae-komi
    };

    const handleStopOsaekomi = () => {
        if (!osaekomiActive || !osaekomiTeam) return;
        triggerHaptic();
        setOsaekomiActive(false);

        const s = osaekomiSeconds;
        const team = osaekomiTeam;

        // FIJ Official Osae-komi thresholds:
        // 5-9s: Yuko
        // 10-19s: Waza-ari
        // 20s: Ippon (handled in timer hook)
        if (s >= 10 && s < 20) {
            registerScore(team, 'wazaari', `Osae-komi (${s} segundos -> Waza-ari)`);
        } else if (s >= 5 && s < 10) {
            registerScore(team, 'yuko', `Osae-komi (${s} segundos -> Yuko)`);
        }
        setOsaekomiSeconds(0);
        setOsaekomiTeam(null);
    };

    // Toggle Golden Score
    const handleToggleGoldenScore = () => {
        triggerHaptic();
        setIsGoldenScore(prev => !prev);
        setGoldenScoreTime(0);
        setIsRunning(false);
        addToQueue('event', {
            event_type: 'golden_score',
            team_id: null,
            minute: formatTime(time),
            value: 0
        });
    };

    // Undo Last Action
    const handleUndo = () => {
        if (events.length === 0) return;
        const last = events[0];
        const team: 'home' | 'away' = last.team;

        if (last.type === 'ippon') {
            setIppon(p => ({ ...p, [team]: 0 }));
            setFinished(false);
        } else if (last.type === 'wazaari') {
            setWazaari(p => ({ ...p, [team]: Math.max(0, p[team] - 1) }));
            setFinished(false);
        } else if (last.type === 'yuko') {
            setYuko(p => ({ ...p, [team]: Math.max(0, p[team] - 1) }));
        } else if (last.type === 'shido') {
            setShido(p => ({ ...p, [team]: Math.max(0, p[team] - 1) }));
        } else if (last.type === 'hansoku_make') {
            setShido(p => ({ ...p, [team]: Math.max(0, p[team] - 1) }));
            setFinished(false);
        }

        setEvents(prev => prev.slice(1));
    };

    // Finalize Match
    const handleConfirmFinish = async () => {
        registerSystemEvent('match_end', `Judô: Encerrado por ${finishReason}`);
        const homeScoreCalc = (ippon.home * 100) + (wazaari.home * 10) + yuko.home;
        const awayScoreCalc = (ippon.away * 100) + (wazaari.away * 10) + yuko.away;

        await addToQueue('finish', {
            home_score: homeScoreCalc,
            away_score: awayScoreCalc,
            match_details: {
                ...matchData?.match_details,
                judo: {
                    ippon,
                    wazaari,
                    yuko,
                    shido,
                    finish_reason: finishReason,
                    is_golden_score: isGoldenScore,
                    time_remaining: currentTimeString
                }
            }
        });
        navigate(-1);
    };

    const determineWinnerAdvice = () => {
        if (ippon.home > 0) return `${matchData?.home_team?.name} vence por Ippon!`;
        if (ippon.away > 0) return `${matchData?.away_team?.name} vence por Ippon!`;
        if (wazaari.home > wazaari.away) return `${matchData?.home_team?.name} vence por Waza-ari (${wazaari.home} x ${wazaari.away})`;
        if (wazaari.away > wazaari.home) return `${matchData?.away_team?.name} vence por Waza-ari (${wazaari.away} x ${wazaari.home})`;
        if (yuko.home > yuko.away) return `${matchData?.home_team?.name} vence por Yuko (${yuko.home} x ${yuko.away})`;
        if (yuko.away > yuko.home) return `${matchData?.away_team?.name} vence por Yuko (${yuko.away} x ${yuko.home})`;
        if (shido.home >= 3) return `${matchData?.away_team?.name} vence por Hansoku-make do oponente`;
        if (shido.away >= 3) return `${matchData?.home_team?.name} vence por Hansoku-make do oponente`;
        return 'Luta empatada! Ir para Golden Score';
    };

    if (loading || !matchData) {
        return (
            <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white p-4">
                <RefreshCw size={36} className="animate-spin text-blue-500 mb-3" />
                <span className="font-bold text-sm tracking-widest uppercase">Carregando Súmula de Judô...</span>
            </div>
        );
    }

    const homeName = matchData.home_team?.name || 'Lutador Shiro (Branco)';
    const awayName = matchData.away_team?.name || 'Lutador Ao (Azul)';

    return (
        <div className="min-h-screen bg-slate-950 text-white font-sans pb-28 select-none">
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
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 border-b border-slate-800 px-3 py-2.5 sticky top-0 z-40 flex items-center justify-between shadow-xl">
                <button onClick={() => navigate(-1)} className="p-2 bg-slate-800/80 hover:bg-slate-700 active:scale-95 rounded-xl transition border border-slate-700/50">
                    <ArrowLeft size={18} />
                </button>
                <div className="text-center">
                    <div className="flex items-center justify-center gap-1.5">
                        <Award size={15} className="text-blue-400" />
                        <span className="text-xs font-black tracking-wider uppercase bg-gradient-to-r from-blue-400 to-indigo-200 bg-clip-text text-transparent">
                            Judô Oficial (FIJ / CBJ)
                        </span>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400">
                        {isGoldenScore ? '⚡ GOLDEN SCORE' : `Tempo Regulamentar (${durationSeconds / 60} min)`}
                    </span>
                </div>
                <button
                    onClick={() => setShowSettings(!showSettings)}
                    className="p-2 bg-slate-800/80 hover:bg-slate-700 active:scale-95 rounded-xl transition border border-slate-700/50 text-slate-300"
                    title="Configurar Tempo"
                >
                    <Settings size={18} />
                </button>
            </div>

            {/* Settings Drawer */}
            {showSettings && (
                <div className="bg-slate-900 border-b border-blue-600/40 p-3 mx-2 my-2 rounded-2xl shadow-2xl backdrop-blur animate-in fade-in slide-in-from-top-2">
                    <div className="text-xs font-black text-blue-400 uppercase mb-2 flex items-center gap-1.5">
                        <Settings size={13} /> Tempo de Luta
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        {[
                            { name: '4 Minutos (Sênior/Júnior)', secs: 240 },
                            { name: '3 Minutos (Sub-15)', secs: 180 },
                            { name: '2 Minutos (Sub-13)', secs: 120 },
                        ].map((b, i) => (
                            <button
                                key={i}
                                onClick={() => {
                                    setDurationSeconds(b.secs);
                                    setTime(b.secs);
                                    setIsRunning(false);
                                    setIsGoldenScore(false);
                                    setShowSettings(false);
                                }}
                                className={`text-[11px] font-bold py-2 px-2.5 rounded-xl border transition text-center ${durationSeconds === b.secs && !isGoldenScore
                                    ? 'bg-blue-600 text-white border-blue-400 shadow-md'
                                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                                    }`}
                            >
                                {b.name}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Scoreboard Hero Section */}
            <div className="p-3 max-w-4xl mx-auto">
                {/* Timer & Golden Score Box */}
                <div className="bg-gradient-to-b from-slate-900 to-black border-2 border-slate-800 rounded-3xl p-3 mb-3 shadow-2xl flex flex-col items-center">
                    <div className="flex items-center gap-2 w-full justify-between px-2 mb-1">
                        <div className="flex items-center gap-1.5">
                            <Clock size={13} className="text-slate-400" />
                            <span className="text-[10px] font-bold tracking-widest uppercase text-slate-400">
                                {isGoldenScore ? 'Tempo Golden Score' : 'Tempo de Luta'}
                            </span>
                        </div>
                        <button
                            onClick={handleToggleGoldenScore}
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-lg border transition flex items-center gap-1 ${isGoldenScore ? 'bg-amber-600 text-white border-amber-400 animate-pulse' : 'bg-slate-800 text-slate-400 border-slate-700'}`}
                        >
                            <Flame size={11} /> {isGoldenScore ? 'Golden Score Ativo' : 'Ativar Golden Score'}
                        </button>
                    </div>

                    <div className={`text-6xl sm:text-7xl font-black font-mono tracking-tight my-1 ${isGoldenScore ? 'text-amber-400 animate-pulse' : time <= 30 && time > 0 ? 'text-red-500 animate-pulse' : time === 0 ? 'text-red-600' : 'text-blue-400'}`}>
                        {currentTimeString}
                    </div>

                    <div className="flex items-center gap-2 mt-2 w-full max-w-xs">
                        <button
                            onClick={() => { triggerHaptic(); setIsRunning(!isRunning); }}
                            disabled={finished}
                            className={`flex-1 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition flex items-center justify-center gap-1.5 ${isRunning ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'}`}
                        >
                            {isRunning ? <><Pause size={14} /> Mate (Pausar)</> : <><Play size={14} /> Hajime (Começar)</>}
                        </button>
                        <button
                            onClick={() => { setTime(durationSeconds); setIsRunning(false); setGoldenScoreTime(0); setIsGoldenScore(false); setFinished(false); }}
                            className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 active:scale-95 rounded-2xl text-slate-300 border border-slate-700 transition"
                            title="Reiniciar Tempo"
                        >
                            <RefreshCw size={15} />
                        </button>
                    </div>
                </div>

                {/* Osae-komi (Immobilization) Special Live Bar */}
                <div className={`rounded-2xl p-2.5 mb-3 border transition shadow-lg ${osaekomiActive ? 'bg-amber-950/70 border-amber-500 animate-pulse' : 'bg-slate-900/60 border-slate-800'}`}>
                    <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-1.5">
                            <span className="text-xs font-black uppercase tracking-wider text-amber-400">⏱️ Osae-komi (Imobilização)</span>
                            {osaekomiActive && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500 text-black uppercase">
                                    {osaekomiTeam === 'home' ? homeName : awayName}
                                </span>
                            )}
                        </div>
                        <span className="text-xl font-black font-mono text-amber-300">{osaekomiSeconds}s</span>
                    </div>

                    <div className="flex items-center gap-2 text-[10px] text-slate-400 mb-2">
                        <span className={osaekomiSeconds >= 5 ? 'text-emerald-400 font-bold' : ''}>5-9s: Yuko</span> •
                        <span className={osaekomiSeconds >= 10 ? 'text-indigo-400 font-bold' : ''}> 10-19s: Waza-ari</span> •
                        <span className={osaekomiSeconds >= 20 ? 'text-amber-400 font-bold' : ''}> 20s: IPPON!</span>
                    </div>

                    {osaekomiActive ? (
                        <button
                            onClick={handleStopOsaekomi}
                            className="w-full py-2 bg-red-600 hover:bg-red-700 active:scale-95 rounded-xl font-black text-xs uppercase text-white shadow"
                        >
                            Toketa (Interromper Imobilização)
                        </button>
                    ) : (
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                onClick={() => handleStartOsaekomi('home')}
                                disabled={finished}
                                className="py-2 bg-slate-800 hover:bg-slate-700 active:scale-95 rounded-xl font-bold text-[11px] text-slate-200 border border-slate-700"
                            >
                                Iniciar Osaekomi (Shiro)
                            </button>
                            <button
                                onClick={() => handleStartOsaekomi('away')}
                                disabled={finished}
                                className="py-2 bg-blue-900 hover:bg-blue-800 active:scale-95 rounded-xl font-bold text-[11px] text-blue-100 border border-blue-700"
                            >
                                Iniciar Osaekomi (Ao)
                            </button>
                        </div>
                    )}
                </div>

                {/* Fighters Score Panels (Shiro - White vs Ao - Blue) */}
                <div className="grid grid-cols-2 gap-2.5 mb-3">
                    {/* Shiro (Branco) */}
                    <div className="bg-gradient-to-b from-slate-900 to-black border-2 border-slate-600 rounded-3xl p-3 shadow-xl flex flex-col justify-between relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-slate-200"></div>
                        <div className="text-center">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">Shiro (Branco)</span>
                            <h2 className="text-sm font-black text-white truncate mt-0.5">{homeName}</h2>
                        </div>

                        {/* Placar Oficial Judô: Ippon / Waza-ari / Yuko */}
                        <div className="grid grid-cols-3 gap-1 my-2 text-center">
                            <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl p-1.5">
                                <span className="text-[9px] font-black text-amber-400 uppercase block">Ippon</span>
                                <span className="text-3xl font-black font-mono text-amber-300">{ippon.home}</span>
                            </div>
                            <div className="bg-indigo-950/40 border border-indigo-500/40 rounded-xl p-1.5">
                                <span className="text-[9px] font-black text-indigo-400 uppercase block">Waza-ari</span>
                                <span className="text-3xl font-black font-mono text-indigo-300">{wazaari.home}</span>
                            </div>
                            <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-1.5">
                                <span className="text-[9px] font-black text-emerald-400 uppercase block">Yuko</span>
                                <span className="text-3xl font-black font-mono text-emerald-300">{yuko.home}</span>
                            </div>
                        </div>

                        {/* Punições (Shido) */}
                        <div className="pt-2 border-t border-slate-800 text-center">
                            <div className="flex items-center justify-between px-1">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">Shido (Punições):</span>
                                <span className="text-xs font-black text-yellow-400 font-mono">{shido.home} / 3</span>
                            </div>
                            <div className="flex justify-center gap-1.5 mt-1">
                                {[1, 2, 3].map(step => (
                                    <div
                                        key={step}
                                        className={`w-6 h-3 rounded-md transition ${shido.home >= step ? (step === 3 ? 'bg-red-600' : 'bg-yellow-400') : 'bg-slate-800 border border-slate-700'}`}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Ao (Azul) */}
                    <div className="bg-gradient-to-b from-blue-950/60 to-black border-2 border-blue-600 rounded-3xl p-3 shadow-xl flex flex-col justify-between relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-blue-500"></div>
                        <div className="text-center">
                            <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Ao (Azul)</span>
                            <h2 className="text-sm font-black text-white truncate mt-0.5">{awayName}</h2>
                        </div>

                        {/* Placar Oficial Judô: Ippon / Waza-ari / Yuko */}
                        <div className="grid grid-cols-3 gap-1 my-2 text-center">
                            <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl p-1.5">
                                <span className="text-[9px] font-black text-amber-400 uppercase block">Ippon</span>
                                <span className="text-3xl font-black font-mono text-amber-300">{ippon.away}</span>
                            </div>
                            <div className="bg-indigo-950/40 border border-indigo-500/40 rounded-xl p-1.5">
                                <span className="text-[9px] font-black text-indigo-400 uppercase block">Waza-ari</span>
                                <span className="text-3xl font-black font-mono text-indigo-300">{wazaari.away}</span>
                            </div>
                            <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-1.5">
                                <span className="text-[9px] font-black text-emerald-400 uppercase block">Yuko</span>
                                <span className="text-3xl font-black font-mono text-emerald-300">{yuko.away}</span>
                            </div>
                        </div>

                        {/* Punições (Shido) */}
                        <div className="pt-2 border-t border-slate-800 text-center">
                            <div className="flex items-center justify-between px-1">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">Shido (Punições):</span>
                                <span className="text-xs font-black text-yellow-400 font-mono">{shido.away} / 3</span>
                            </div>
                            <div className="flex justify-center gap-1.5 mt-1">
                                {[1, 2, 3].map(step => (
                                    <div
                                        key={step}
                                        className={`w-6 h-3 rounded-md transition ${shido.away >= step ? (step === 3 ? 'bg-red-600' : 'bg-yellow-400') : 'bg-slate-800 border border-slate-700'}`}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Score Action Buttons (2-Column Mobile Grid) */}
                <div className="grid grid-cols-2 gap-2.5">
                    {(['home', 'away'] as const).map(team => {
                        const isHome = team === 'home';
                        const theme = isHome ? 'slate' : 'blue';
                        return (
                            <div key={team} className="space-y-1.5">
                                {/* IPPON DIRETO */}
                                <button
                                    onClick={() => registerScore(team, 'ippon', 'Ippon Direto')}
                                    disabled={finished}
                                    className="w-full py-3 bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-700 hover:from-amber-500 hover:to-yellow-500 active:scale-95 rounded-2xl font-black text-xs uppercase tracking-wider text-black border-b-4 border-amber-900 shadow-lg transition"
                                >
                                    🥋 IPPON (Vitória)
                                </button>

                                {/* WAZA-ARI */}
                                <button
                                    onClick={() => registerScore(team, 'wazaari')}
                                    disabled={finished}
                                    className="w-full py-2.5 bg-indigo-700 hover:bg-indigo-600 active:scale-95 rounded-2xl font-black text-xs uppercase tracking-wide text-white border-b-4 border-indigo-950 shadow transition"
                                >
                                    WAZA-ARI (½ Ponto)
                                </button>

                                {/* YUKO (2026 / 2028 Rules) */}
                                <button
                                    onClick={() => registerScore(team, 'yuko')}
                                    disabled={finished}
                                    className="w-full py-2 bg-emerald-700 hover:bg-emerald-600 active:scale-95 rounded-xl font-black text-xs uppercase text-white border-b-2 border-emerald-950 shadow transition"
                                >
                                    YUKO (Menor)
                                </button>

                                {/* SHIDO & HANSOKU-MAKE */}
                                <div className="grid grid-cols-2 gap-1.5 pt-1">
                                    <button
                                        onClick={() => registerPenalty(team, false)}
                                        disabled={finished}
                                        className="py-2 bg-yellow-500 hover:bg-yellow-400 active:scale-95 rounded-xl text-[10px] font-black uppercase text-black border-b-2 border-yellow-700 transition"
                                    >
                                        + Shido
                                    </button>
                                    <button
                                        onClick={() => {
                                            if (window.confirm('Aplicar Hansoku-make Direto (Desclassificação Imediata)?')) {
                                                registerPenalty(team, true);
                                            }
                                        }}
                                        disabled={finished}
                                        className="py-2 bg-red-800 hover:bg-red-700 active:scale-95 rounded-xl text-[9px] font-black uppercase text-white border-b-2 border-red-950 transition"
                                    >
                                        Hansoku-make
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Action Bar (Undo & Finish) */}
                <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-800">
                    <button
                        onClick={handleUndo}
                        disabled={events.length === 0}
                        className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 active:scale-95 rounded-xl text-xs font-bold text-slate-300 border border-slate-700 transition"
                    >
                        <Undo2 size={14} /> Desfazer Lance
                    </button>

                    <button
                        onClick={() => {
                            setFinishReason(determineWinnerAdvice());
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
                        <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                            <Clock size={13} /> Súmula Oficial de Lances ({events.length})
                        </span>
                        <span className="text-[10px] text-slate-500">Mais recentes primeiro</span>
                    </div>

                    <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                        {events.length === 0 ? (
                            <div className="text-center py-6 text-slate-600 text-xs italic bg-slate-900/50 rounded-2xl border border-slate-800/80">
                                Nenhum ponto ou shido registrado ainda.
                            </div>
                        ) : (
                            events.map(ev => {
                                const isHome = ev.team === 'home';
                                return (
                                    <div
                                        key={ev.id}
                                        className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between text-xs shadow-sm"
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono font-bold text-[11px] text-blue-400 w-16">{ev.time}</span>
                                            <span className={`w-2 h-2 rounded-full ${isHome ? 'bg-slate-200' : 'bg-blue-500'}`}></span>
                                            <span className="font-bold text-slate-200">{ev.player_name}</span>
                                        </div>
                                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${isHome ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-blue-950 text-blue-300 border border-blue-800/50'}`}>
                                            {isHome ? homeName : awayName}
                                        </span>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>

            {/* Finish Match Modal */}
            {showFinishModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-slate-900 border-2 border-slate-700 rounded-3xl p-5 w-full max-w-sm shadow-2xl animate-in zoom-in-95">
                        <div className="text-center mb-3">
                            <Swords size={28} className="mx-auto text-blue-400 mb-1" />
                            <h3 className="text-base font-black text-white uppercase">Encerrar Súmula de Judô</h3>
                            <p className="text-xs text-slate-400 mt-1">{determineWinnerAdvice()}</p>
                        </div>

                        <div className="bg-slate-950/80 rounded-2xl p-3 border border-slate-800 mb-3 text-xs space-y-1.5">
                            <div className="flex justify-between font-bold text-slate-300">
                                <span>{homeName}:</span>
                                <span>Ippon: {ippon.home} | Waza-ari: {wazaari.home} | Yuko: {yuko.home} | Shido: {shido.home}</span>
                            </div>
                            <div className="flex justify-between font-bold text-slate-300">
                                <span>{awayName}:</span>
                                <span>Ippon: {ippon.away} | Waza-ari: {wazaari.away} | Yuko: {yuko.away} | Shido: {shido.away}</span>
                            </div>
                        </div>

                        <label className="text-[10px] font-black uppercase text-slate-400 mb-1 block">Motivo / Decisão da Vitória:</label>
                        <select
                            value={finishReason}
                            onChange={e => setFinishReason(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-white mb-4 focus:outline-none focus:border-blue-500"
                        >
                            <option value="Ippon por Projeção">Ippon por Projeção (Tachi-waza)</option>
                            <option value="Ippon por Osaekomi (Imobilização 20s)">Ippon por Osaekomi (Imobilização 20s)</option>
                            <option value="Ippon por Finalização (Shime-waza / Kansetsu-waza)">Ippon por Finalização (Estrangulamento/Chave)</option>
                            <option value="Waza-ari Awasete Ippon (2 Waza-aris)">Waza-ari Awasete Ippon (2 Waza-aris)</option>
                            <option value="Pontuação no Tempo Regulamentar">Pontuação no Tempo Regulamentar</option>
                            <option value="Golden Score">Golden Score</option>
                            <option value="Hansoku-make (3 Shidos do Oponente)">Hansoku-make (3 Shidos do Oponente)</option>
                            <option value="Hansoku-make Direto (Falta Grave)">Hansoku-make Direto (Falta Grave)</option>
                            <option value="Desistência / Lesão (Kiken-gachi)">Desistência / Lesão (Kiken-gachi)</option>
                            <option value="W.O. (Fusen-gachi)">W.O. (Fusen-gachi)</option>
                        </select>

                        <div className="flex gap-2">
                            <button
                                onClick={() => setShowFinishModal(false)}
                                className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-bold text-slate-300 transition"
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
