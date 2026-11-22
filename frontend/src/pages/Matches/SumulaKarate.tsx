import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft, Award, Clock, AlertOctagon, RefreshCw, Undo2,
    ShieldAlert, Swords, Flag, Settings, Play, Pause, Star, CheckCircle2
} from 'lucide-react';
import api from '../../services/api';
import { useOfflineResilience } from '../../hooks/useOfflineResilience';

type KarateEventType =
    | 'karate_ippon'
    | 'karate_wazaari'
    | 'karate_yuko'
    | 'senshu'
    | 'senshu_lost'
    | 'chui'
    | 'hansoku_chui'
    | 'hansoku'
    | 'shikkaku'
    | 'hantei';

export function SumulaKarate() {
    const { id } = useParams();
    const navigate = useNavigate();

    // Mode: Kumite (Combat) or Kata (Forms)
    const [mode, setMode] = useState<'kumite' | 'kata'>('kumite');

    // Loading & Match Data
    const [loading, setLoading] = useState(true);
    const [matchData, setMatchData] = useState<any>(null);
    const [serverTimerLoaded, setServerTimerLoaded] = useState(false);

    // Kumite Timer (Default 3 min = 180s for Senior/U21, 2 min for Junior/Cadet, 1.5 min for U14)
    const [categoryName, setCategoryName] = useState('Sênior / Sub-21 (3 min)');
    const [durationSeconds, setDurationSeconds] = useState(180);
    const [time, setTime] = useState(180);
    const [isRunning, setIsRunning] = useState(false);
    const [finished, setFinished] = useState(false);
    const [showSettings, setShowSettings] = useState(false);

    // Kumite Scores: Aka (Red) vs Ao (Blue)
    const [points, setPoints] = useState({ home: 0, away: 0 }); // Aka = home, Ao = away
    const [senshu, setSenshu] = useState<'home' | 'away' | null>(null);
    const [ipponsCount, setIpponsCount] = useState({ home: 0, away: 0 });
    const [wazaarisCount, setWazaarisCount] = useState({ home: 0, away: 0 });
    const [yukosCount, setYukosCount] = useState({ home: 0, away: 0 });
    const [penalties, setPenalties] = useState<{
        home: { chui: number; hansokuChui: boolean; hansoku: boolean; shikkaku: boolean };
        away: { chui: number; hansokuChui: boolean; hansoku: boolean; shikkaku: boolean };
    }>({
        home: { chui: 0, hansokuChui: false, hansoku: false, shikkaku: false },
        away: { chui: 0, hansokuChui: false, hansoku: false, shikkaku: false },
    });
    const [events, setEvents] = useState<any[]>([]);

    // Kata Mode State (7 Judges: Technical 70%, Athletic 30%, drop 2 highest & 2 lowest)
    const [kataScores, setKataScores] = useState<{
        home: { technical: number[]; athletic: number[] };
        away: { technical: number[]; athletic: number[] };
    }>({
        home: { technical: [7.8, 8.0, 8.2, 8.0, 7.9, 8.1, 8.3], athletic: [7.9, 8.0, 8.1, 7.8, 8.2, 8.0, 8.1] },
        away: { technical: [8.0, 8.1, 8.3, 7.9, 8.2, 8.0, 8.2], athletic: [8.1, 8.2, 8.0, 8.3, 7.9, 8.1, 8.2] },
    });

    // Modals
    const [showFinishModal, setShowFinishModal] = useState(false);
    const [finishReason, setFinishReason] = useState('Pontos no Fim do Tempo');

    // Resilience Shield
    const { isOnline, pendingCount, addToQueue, registerSystemEvent } = useOfflineResilience(id, 'Karate', async (action, data) => {
        let url = '';
        switch (action) {
            case 'event': url = `/admin/matches/${id}/events`; break;
            case 'finish': url = `/admin/matches/${id}/finish`; break;
            case 'patch_match': url = `/admin/matches/${id}`; return await api.patch(url, data);
        }
        if (url) return await api.post(url, data);
    });

    const stateRef = useRef({ time, isRunning, matchData, points, senshu, penalties, finished });
    useEffect(() => {
        stateRef.current = { time, isRunning, matchData, points, senshu, penalties, finished };
    }, [time, isRunning, matchData, points, senshu, penalties, finished]);

    const playBeep = (freq = 550, duration = 0.4) => {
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
                        if (st.categoryName) setCategoryName(st.categoryName);
                        if (st.durationSeconds) setDurationSeconds(st.durationSeconds);
                        if (st.mode) setMode(st.mode);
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

                    // Reconstruct points and senshu from history
                    let hPts = 0, aPts = 0;
                    let hIppon = 0, aIppon = 0;
                    let hWaza = 0, aWaza = 0;
                    let hYuko = 0, aYuko = 0;
                    let sTeam: 'home' | 'away' | null = null;

                    history.forEach((e: any) => {
                        if (e.type === 'karate_ippon') {
                            if (e.team === 'home') { hPts += 3; hIppon++; } else { aPts += 3; aIppon++; }
                        } else if (e.type === 'karate_wazaari') {
                            if (e.team === 'home') { hPts += 2; hWaza++; } else { aPts += 2; aWaza++; }
                        } else if (e.type === 'karate_yuko') {
                            if (e.team === 'home') { hPts += 1; hYuko++; } else { aPts += 1; aYuko++; }
                        } else if (e.type === 'senshu') {
                            sTeam = e.team;
                        } else if (e.type === 'senshu_lost') {
                            sTeam = null;
                        }
                    });

                    setPoints({ home: hPts, away: aPts });
                    setIpponsCount({ home: hIppon, away: aIppon });
                    setWazaarisCount({ home: hWaza, away: aWaza });
                    setYukosCount({ home: hYuko, away: aYuko });
                    setSenshu(sTeam);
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
        if (isRunning && time > 0 && !finished && mode === 'kumite') {
            interval = setInterval(() => {
                setTime(t => {
                    // Ato Shibaraku: Last 15 seconds official warning horn!
                    if (t === 16) {
                        playBeep(700, 0.6);
                    }
                    if (t <= 1) {
                        setIsRunning(false);
                        setFinished(true);
                        playBeep(440, 1.2);
                        return 0;
                    }
                    return t - 1;
                });
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [isRunning, time, finished, mode]);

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
                            mode,
                            categoryName,
                            durationSeconds,
                            updated_at: Date.now()
                        }
                    }
                });
            } catch (e) { }
        }, 5000);
        return () => clearInterval(pingInterval);
    }, [id, isOnline, finished, mode, categoryName, durationSeconds]);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    // Calculate Kata Scores (WKF 2026: 7 judges, drop 2 highest & 2 lowest, 70% technical, 30% athletic)
    const calculateKataScore = (technical: number[], athletic: number[]) => {
        const trimmedTech = [...technical].sort((a, b) => a - b).slice(2, 5); // Take middle 3 of 7
        const trimmedAth = [...athletic].sort((a, b) => a - b).slice(2, 5); // Take middle 3 of 7

        const sumTech = trimmedTech.reduce((a, b) => a + b, 0);
        const sumAth = trimmedAth.reduce((a, b) => a + b, 0);

        const total = (sumTech * 0.7) + (sumAth * 0.3);
        return {
            total: total.toFixed(2),
            techSum: sumTech.toFixed(1),
            athSum: sumAth.toFixed(1)
        };
    };

    // Register Kumite Score
    const registerScore = (team: 'home' | 'away', type: 'karate_ippon' | 'karate_wazaari' | 'karate_yuko') => {
        if (finished || !matchData) return;
        triggerHaptic();

        const teamId = team === 'home' ? matchData.home_team_id : matchData.away_team_id;
        const pts = type === 'karate_ippon' ? 3 : type === 'karate_wazaari' ? 2 : 1;
        const nextPts = points[team] + pts;
        const oppTeam = team === 'home' ? 'away' : 'home';
        const oppPts = points[oppTeam];

        setPoints(p => ({ ...p, [team]: nextPts }));
        if (type === 'karate_ippon') setIpponsCount(p => ({ ...p, [team]: p[team] + 1 }));
        if (type === 'karate_wazaari') setWazaarisCount(p => ({ ...p, [team]: p[team] + 1 }));
        if (type === 'karate_yuko') setYukosCount(p => ({ ...p, [team]: p[team] + 1 }));

        // Senshu check: If nobody has senshu and points were 0-0, assign Senshu!
        let awardedSenshu = false;
        if (!senshu && points.home === 0 && points.away === 0) {
            setSenshu(team);
            awardedSenshu = true;
            addToQueue('event', {
                event_type: 'senshu',
                team_id: teamId,
                minute: formatTime(time),
                value: 0,
                metadata: { label: 'Senshu (1º Ponto Sem Oposição Conquistado)' }
            });
        }

        const label = type === 'karate_ippon' ? 'Ippon (3 pts - Chute Jodan/Chão)' : type === 'karate_wazaari' ? 'Waza-ari (2 pts - Chute Chudan)' : 'Yuko (1 pt - Soco Tsuki)';

        const newEv = {
            id: Date.now(),
            type,
            team,
            time: formatTime(time),
            player_name: `${label}${awardedSenshu ? ' + Senshu 🥇' : ''}`,
            value: pts
        };
        setEvents(prev => [newEv, ...prev]);

        addToQueue('event', {
            event_type: type,
            team_id: teamId,
            minute: formatTime(time),
            value: pts,
            metadata: { label }
        });

        // WKF 2026: 8-Point Gap Rule (Encerramento automático por diferença de 8 pontos!)
        if (Math.abs(nextPts - oppPts) >= 8) {
            setFinished(true);
            setIsRunning(false);
            playBeep(880, 1.5);
            setFinishReason(`Diferença de 8 Pontos (${nextPts} x ${oppPts})`);
            alert(`🥋 VITÓRIA POR SUPERIORIDADE TÉCNICA! Diferença atingiu 8 pontos conforme regulamento WKF.`);
        }
    };

    // Penalties (WKF 2026 Escala Oficial: Chui 1, 2, 3 -> Hansoku Chui -> Hansoku -> Shikkaku)
    const registerPenalty = (team: 'home' | 'away', penaltyType: 'chui' | 'hansoku_chui' | 'hansoku' | 'shikkaku') => {
        if (finished || !matchData) return;
        triggerHaptic(60);

        const teamId = team === 'home' ? matchData.home_team_id : matchData.away_team_id;
        const cur = penalties[team];

        let label = '';
        if (penaltyType === 'chui') {
            const nextChui = Math.min(3, cur.chui + 1);
            setPenalties(p => ({ ...p, [team]: { ...p[team], chui: nextChui } }));
            label = `Chui ${nextChui} (Advertência Leve)`;
        } else if (penaltyType === 'hansoku_chui') {
            setPenalties(p => ({ ...p, [team]: { ...p[team], hansokuChui: true } }));
            label = `Hansoku Chui (Aviso de Desclassificação)`;

            // If committed in last 15 seconds, athlete loses Senshu if they held it!
            if (time <= 15 && senshu === team) {
                setSenshu(null);
                addToQueue('event', {
                    event_type: 'senshu_lost',
                    team_id: teamId,
                    minute: formatTime(time),
                    value: 0,
                    metadata: { label: 'Perda do Senshu por Hansoku Chui nos últimos 15s' }
                });
            }
        } else if (penaltyType === 'hansoku') {
            setPenalties(p => ({ ...p, [team]: { ...p[team], hansoku: true } }));
            setFinished(true);
            setIsRunning(false);
            playBeep(300, 1.5);
            label = `Hansoku (Desclassificação da Luta)`;
            setFinishReason('Hansoku (Desclassificação)');
        } else if (penaltyType === 'shikkaku') {
            setPenalties(p => ({ ...p, [team]: { ...p[team], shikkaku: true } }));
            setFinished(true);
            setIsRunning(false);
            playBeep(300, 2.0);
            label = `Shikkaku (Expulsão do Torneio)`;
            setFinishReason('Shikkaku (Expulsão por Conduta/Falta Grave)');
        }

        const newEv = {
            id: Date.now(),
            type: penaltyType,
            team,
            time: formatTime(time),
            player_name: label,
            value: 0
        };
        setEvents(prev => [newEv, ...prev]);

        addToQueue('event', {
            event_type: penaltyType,
            team_id: teamId,
            minute: formatTime(time),
            value: 0,
            metadata: { label }
        });
    };

    // Torimasen: Cancel Senshu
    const handleCancelSenshu = () => {
        triggerHaptic();
        setSenshu(null);
        const newEv = {
            id: Date.now(),
            type: 'senshu_lost',
            team: 'home',
            time: formatTime(time),
            player_name: 'Torimasen (Senshu Anulado)',
            value: 0
        };
        setEvents(prev => [newEv, ...prev]);
        addToQueue('event', {
            event_type: 'senshu_lost',
            team_id: null,
            minute: formatTime(time),
            value: 0,
            metadata: { label: 'Senshu Anulado (Torimasen)' }
        });
    };

    // Undo Last Action
    const handleUndo = () => {
        if (events.length === 0) return;
        const last = events[0];
        const team: 'home' | 'away' = last.team;

        if (last.type === 'karate_ippon') {
            setPoints(p => ({ ...p, [team]: Math.max(0, p[team] - 3) }));
            setIpponsCount(p => ({ ...p, [team]: Math.max(0, p[team] - 1) }));
            setFinished(false);
        } else if (last.type === 'karate_wazaari') {
            setPoints(p => ({ ...p, [team]: Math.max(0, p[team] - 2) }));
            setWazaarisCount(p => ({ ...p, [team]: Math.max(0, p[team] - 1) }));
            setFinished(false);
        } else if (last.type === 'karate_yuko') {
            setPoints(p => ({ ...p, [team]: Math.max(0, p[team] - 1) }));
            setYukosCount(p => ({ ...p, [team]: Math.max(0, p[team] - 1) }));
            setFinished(false);
        } else if (last.type === 'chui') {
            setPenalties(p => ({ ...p, [team]: { ...p[team], chui: Math.max(0, p[team].chui - 1) } }));
        } else if (last.type === 'hansoku_chui') {
            setPenalties(p => ({ ...p, [team]: { ...p[team], hansokuChui: false } }));
        } else if (last.type === 'hansoku' || last.type === 'shikkaku') {
            setPenalties(p => ({ ...p, [team]: { ...p[team], hansoku: false, shikkaku: false } }));
            setFinished(false);
        } else if (last.type === 'senshu') {
            setSenshu(null);
        }

        setEvents(prev => prev.slice(1));
    };

    // Confirm Finish
    const handleConfirmFinish = async () => {
        registerSystemEvent('match_end', `Karatê (${mode}): Encerrado por ${finishReason}`);
        await addToQueue('finish', {
            home_score: points.home,
            away_score: points.away,
            match_details: {
                ...matchData?.match_details,
                karate: {
                    mode,
                    points,
                    senshu,
                    ippons: ipponsCount,
                    wazaaris: wazaarisCount,
                    yukos: yukosCount,
                    penalties,
                    finish_reason: finishReason,
                    time_remaining: formatTime(time)
                }
            }
        });
        navigate(-1);
    };

    const determineWinnerAdvice = () => {
        if (Math.abs(points.home - points.away) >= 8) {
            return points.home > points.away
                ? `${matchData?.home_team?.name} vence por Superioridade (8 Pontos de Diferença)`
                : `${matchData?.away_team?.name} vence por Superioridade (8 Pontos de Diferença)`;
        }
        if (points.home > points.away) return `${matchData?.home_team?.name} vence por Pontos (${points.home} x ${points.away})`;
        if (points.away > points.home) return `${matchData?.away_team?.name} vence por Pontos (${points.away} x ${points.home})`;
        // Tie-breakers WKF 2026: Senshu -> Ippons -> Waza-aris -> Hantei
        if (senshu === 'home') return `${matchData?.home_team?.name} vence por Senshu (Primeiro Ponto)`;
        if (senshu === 'away') return `${matchData?.away_team?.name} vence por Senshu (Primeiro Ponto)`;
        if (ipponsCount.home > ipponsCount.away) return `${matchData?.home_team?.name} vence por Maior Nº de Ippons`;
        if (ipponsCount.away > ipponsCount.home) return `${matchData?.away_team?.name} vence por Maior Nº de Ippons`;
        if (wazaarisCount.home > wazaarisCount.away) return `${matchData?.home_team?.name} vence por Maior Nº de Waza-aris`;
        if (wazaarisCount.away > wazaarisCount.home) return `${matchData?.away_team?.name} vence por Maior Nº de Waza-aris`;
        return 'Empate total! Decisão por Hantei (Votação dos Árbitros)';
    };

    if (loading || !matchData) {
        return (
            <div className="min-h-screen bg-neutral-950 flex flex-col items-center justify-center text-white p-4">
                <RefreshCw size={36} className="animate-spin text-red-500 mb-3" />
                <span className="font-bold text-sm tracking-widest uppercase">Carregando Súmula de Karatê (WKF 2026)...</span>
            </div>
        );
    }

    const homeName = matchData.home_team?.name || 'Aka (Vermelho)';
    const awayName = matchData.away_team?.name || 'Ao (Azul)';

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
                        <Award size={15} className="text-amber-400" />
                        <span className="text-xs font-black tracking-wider uppercase bg-gradient-to-r from-amber-400 to-yellow-200 bg-clip-text text-transparent">
                            Karatê WKF 2026
                        </span>
                    </div>
                    {/* Toggle Mode: Kumite vs Kata */}
                    <div className="flex items-center justify-center gap-2 mt-0.5">
                        <button
                            onClick={() => setMode('kumite')}
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full transition ${mode === 'kumite' ? 'bg-red-600 text-white shadow' : 'text-neutral-400'}`}
                        >
                            Kumite (Luta)
                        </button>
                        <button
                            onClick={() => setMode('kata')}
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full transition ${mode === 'kata' ? 'bg-amber-600 text-white shadow' : 'text-neutral-400'}`}
                        >
                            Kata (Formas)
                        </button>
                    </div>
                </div>
                <button
                    onClick={() => setShowSettings(!showSettings)}
                    className="p-2 bg-neutral-800/80 hover:bg-neutral-700 active:scale-95 rounded-xl transition border border-neutral-700/50 text-neutral-300"
                    title="Configurar Categoria"
                >
                    <Settings size={18} />
                </button>
            </div>

            {/* Settings Drawer */}
            {showSettings && (
                <div className="bg-neutral-900 border-b border-red-600/40 p-3 mx-2 my-2 rounded-2xl shadow-2xl backdrop-blur animate-in fade-in slide-in-from-top-2">
                    <div className="text-xs font-black text-amber-400 uppercase mb-2 flex items-center gap-1.5">
                        <Settings size={13} /> Categoria & Tempo WKF 2026
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        {[
                            { name: 'Sênior / Sub-21 (3 min)', secs: 180 },
                            { name: 'Cadete / Júnior (2 min)', secs: 120 },
                            { name: 'Sub-14 (1.5 min)', secs: 90 },
                        ].map((b, i) => (
                            <button
                                key={i}
                                onClick={() => {
                                    setCategoryName(b.name);
                                    setDurationSeconds(b.secs);
                                    setTime(b.secs);
                                    setIsRunning(false);
                                    setShowSettings(false);
                                }}
                                className={`text-[10px] font-bold py-2 px-2 rounded-xl border transition text-center ${durationSeconds === b.secs
                                    ? 'bg-red-600 text-white border-red-400 shadow-md'
                                    : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-neutral-700'
                                    }`}
                            >
                                {b.name}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {mode === 'kumite' ? (
                /* KUMITE COMBAT VIEW */
                <div className="p-3 max-w-4xl mx-auto">
                    {/* Timer Box & Ato Shibaraku */}
                    <div className="bg-gradient-to-b from-neutral-900 to-black border-2 border-neutral-800 rounded-3xl p-3 mb-3 shadow-2xl flex flex-col items-center">
                        <div className="flex items-center gap-2 w-full justify-between px-2 mb-1">
                            <span className="text-[10px] font-bold tracking-widest uppercase text-neutral-400">
                                {categoryName}
                            </span>
                            {time <= 15 && time > 0 && (
                                <span className="text-[9px] font-black uppercase text-amber-400 animate-pulse bg-amber-950/60 border border-amber-500/50 px-2 py-0.5 rounded-lg">
                                    🚨 ATO SHIBARAKU (Últimos 15s)
                                </span>
                            )}
                        </div>

                        <div className={`text-6xl sm:text-7xl font-black font-mono tracking-tight my-1 ${time <= 15 && time > 0 ? 'text-amber-400 animate-pulse' : time === 0 ? 'text-red-600' : 'text-white'}`}>
                            {formatTime(time)}
                        </div>

                        <div className="flex items-center gap-2 mt-2 w-full max-w-xs">
                            <button
                                onClick={() => { triggerHaptic(); setIsRunning(!isRunning); }}
                                disabled={finished}
                                className={`flex-1 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition flex items-center justify-center gap-1.5 ${isRunning ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'}`}
                            >
                                {isRunning ? <><Pause size={14} /> Yame (Pausar)</> : <><Play size={14} /> Shobu Hajime</>}
                            </button>
                            <button
                                onClick={() => { setTime(durationSeconds); setIsRunning(false); setFinished(false); }}
                                className="px-3.5 py-2.5 bg-neutral-800 hover:bg-neutral-700 active:scale-95 rounded-2xl text-neutral-300 border border-neutral-700 transition"
                                title="Reiniciar Tempo"
                            >
                                <RefreshCw size={15} />
                            </button>
                        </div>
                    </div>

                    {/* Senshu Indicator Bar */}
                    <div className="bg-neutral-900/80 border border-neutral-800 rounded-2xl p-2.5 mb-3 flex items-center justify-between shadow">
                        <div className="flex items-center gap-2">
                            <Star size={16} className={senshu ? 'text-amber-400 fill-amber-400 animate-bounce' : 'text-neutral-600'} />
                            <div>
                                <span className="text-xs font-black uppercase text-amber-400 block">Senshu (Vantagem 1º Ponto)</span>
                                <span className="text-[10px] text-neutral-400">
                                    {senshu ? (senshu === 'home' ? `Detido por Aka (${homeName})` : `Detido por Ao (${awayName})`) : 'Nenhum atleta detém Senshu ainda'}
                                </span>
                            </div>
                        </div>
                        {senshu && (
                            <button
                                onClick={handleCancelSenshu}
                                className="text-[9px] font-black uppercase px-2 py-1 bg-red-950 hover:bg-red-900 text-red-300 border border-red-700 rounded-lg active:scale-95 transition"
                            >
                                Torimasen (Anular)
                            </button>
                        )}
                    </div>

                    {/* Fighters Heads-Up Score Display (Aka - Red vs Ao - Blue) */}
                    <div className="grid grid-cols-2 gap-2.5 mb-3">
                        {/* Aka (Vermelho) */}
                        <div className="bg-gradient-to-b from-red-950/60 to-black border-2 border-red-600 rounded-3xl p-3 shadow-xl flex flex-col justify-between relative overflow-hidden">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-red-500"></div>
                            <div className="text-center">
                                <div className="flex items-center justify-center gap-1">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-red-400">Aka (Vermelho)</span>
                                    {senshu === 'home' && <Star size={12} className="text-amber-400 fill-amber-400" />}
                                </div>
                                <h2 className="text-sm font-black text-white truncate mt-0.5">{homeName}</h2>
                            </div>

                            <div className="text-center my-1">
                                <div className="text-6xl sm:text-7xl font-black font-mono text-white tracking-tighter drop-shadow-md">
                                    {points.home}
                                </div>
                                <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-widest">Pontos</span>
                            </div>

                            <div className="grid grid-cols-3 gap-1 pt-1 border-t border-neutral-800 text-center text-[10px]">
                                <div className="bg-neutral-900 rounded-lg py-1">
                                    <span className="text-[8px] text-neutral-400 block">Ippon</span>
                                    <span className="font-bold text-white">{ipponsCount.home}</span>
                                </div>
                                <div className="bg-neutral-900 rounded-lg py-1">
                                    <span className="text-[8px] text-neutral-400 block">Waza</span>
                                    <span className="font-bold text-white">{wazaarisCount.home}</span>
                                </div>
                                <div className="bg-neutral-900 rounded-lg py-1">
                                    <span className="text-[8px] text-neutral-400 block">Yuko</span>
                                    <span className="font-bold text-white">{yukosCount.home}</span>
                                </div>
                            </div>

                            {/* Punições Chui / Hansoku */}
                            <div className="mt-2 text-center text-[9px] font-bold text-neutral-400">
                                <span>Chui: {penalties.home.chui}/3</span>
                                {penalties.home.hansokuChui && <span className="text-amber-400 ml-1.5">• Hansoku Chui</span>}
                                {penalties.home.hansoku && <span className="text-red-500 ml-1.5">• HANSOKU</span>}
                            </div>
                        </div>

                        {/* Ao (Azul) */}
                        <div className="bg-gradient-to-b from-blue-950/60 to-black border-2 border-blue-600 rounded-3xl p-3 shadow-xl flex flex-col justify-between relative overflow-hidden">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-blue-500"></div>
                            <div className="text-center">
                                <div className="flex items-center justify-center gap-1">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-blue-400">Ao (Azul)</span>
                                    {senshu === 'away' && <Star size={12} className="text-amber-400 fill-amber-400" />}
                                </div>
                                <h2 className="text-sm font-black text-white truncate mt-0.5">{awayName}</h2>
                            </div>

                            <div className="text-center my-1">
                                <div className="text-6xl sm:text-7xl font-black font-mono text-white tracking-tighter drop-shadow-md">
                                    {points.away}
                                </div>
                                <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-widest">Pontos</span>
                            </div>

                            <div className="grid grid-cols-3 gap-1 pt-1 border-t border-neutral-800 text-center text-[10px]">
                                <div className="bg-neutral-900 rounded-lg py-1">
                                    <span className="text-[8px] text-neutral-400 block">Ippon</span>
                                    <span className="font-bold text-white">{ipponsCount.away}</span>
                                </div>
                                <div className="bg-neutral-900 rounded-lg py-1">
                                    <span className="text-[8px] text-neutral-400 block">Waza</span>
                                    <span className="font-bold text-white">{wazaarisCount.away}</span>
                                </div>
                                <div className="bg-neutral-900 rounded-lg py-1">
                                    <span className="text-[8px] text-neutral-400 block">Yuko</span>
                                    <span className="font-bold text-white">{yukosCount.away}</span>
                                </div>
                            </div>

                            {/* Punições Chui / Hansoku */}
                            <div className="mt-2 text-center text-[9px] font-bold text-neutral-400">
                                <span>Chui: {penalties.away.chui}/3</span>
                                {penalties.away.hansokuChui && <span className="text-amber-400 ml-1.5">• Hansoku Chui</span>}
                                {penalties.away.hansoku && <span className="text-red-500 ml-1.5">• HANSOKU</span>}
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
                                    {/* IPPON (3 pts) */}
                                    <button
                                        onClick={() => registerScore(team, 'karate_ippon')}
                                        disabled={finished}
                                        className="w-full py-3 bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-700 hover:from-amber-500 hover:to-yellow-500 active:scale-95 rounded-2xl font-black text-xs uppercase tracking-wider text-black border-b-4 border-amber-900 shadow-lg transition"
                                    >
                                        🥋 IPPON (+3 pts)<br /><span className="text-[9px] font-normal opacity-80">Chute Jodan / Oponente Chão</span>
                                    </button>

                                    {/* WAZA-ARI (2 pts) */}
                                    <button
                                        onClick={() => registerScore(team, 'karate_wazaari')}
                                        disabled={finished}
                                        className="w-full py-2.5 bg-indigo-700 hover:bg-indigo-600 active:scale-95 rounded-2xl font-black text-xs uppercase tracking-wide text-white border-b-4 border-indigo-950 shadow transition"
                                    >
                                        WAZA-ARI (+2 pts)<br /><span className="text-[9px] font-normal opacity-80">Chute Chudan</span>
                                    </button>

                                    {/* YUKO (1 pt) */}
                                    <button
                                        onClick={() => registerScore(team, 'karate_yuko')}
                                        disabled={finished}
                                        className="w-full py-2 bg-emerald-700 hover:bg-emerald-600 active:scale-95 rounded-xl font-black text-xs uppercase text-white border-b-2 border-emerald-950 shadow transition"
                                    >
                                        YUKO (+1 pt)<br /><span className="text-[9px] font-normal opacity-80">Soco Tsuki Válido</span>
                                    </button>

                                    {/* PUNIÇÕES */}
                                    <div className="grid grid-cols-2 gap-1 pt-1">
                                        <button
                                            onClick={() => registerPenalty(team, 'chui')}
                                            disabled={finished}
                                            className="py-2 bg-neutral-800 hover:bg-neutral-700 active:scale-95 rounded-xl text-[10px] font-black uppercase text-amber-300 border border-neutral-700"
                                        >
                                            + Chui
                                        </button>
                                        <button
                                            onClick={() => registerPenalty(team, 'hansoku_chui')}
                                            disabled={finished}
                                            className="py-2 bg-amber-900 hover:bg-amber-800 active:scale-95 rounded-xl text-[9px] font-black uppercase text-amber-200 border border-amber-700"
                                        >
                                            Hansoku Chui
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-1">
                                        <button
                                            onClick={() => {
                                                if (window.confirm('Aplicar HANSOKU (Desclassificação da luta)?')) {
                                                    registerPenalty(team, 'hansoku');
                                                }
                                            }}
                                            disabled={finished}
                                            className="py-1.5 bg-red-950 hover:bg-red-900 active:scale-95 rounded-xl text-[9px] font-black uppercase text-red-300 border border-red-800"
                                        >
                                            Hansoku (DQ)
                                        </button>
                                        <button
                                            onClick={() => {
                                                if (window.confirm('Aplicar SHIKKAKU (Expulsão de todo o torneio)?')) {
                                                    registerPenalty(team, 'shikkaku');
                                                }
                                            }}
                                            disabled={finished}
                                            className="py-1.5 bg-black hover:bg-neutral-900 active:scale-95 rounded-xl text-[9px] font-black uppercase text-red-500 border border-red-900"
                                        >
                                            Shikkaku
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Action Bar (Undo & Finish) */}
                    <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-neutral-800">
                        <button
                            onClick={handleUndo}
                            disabled={events.length === 0}
                            className="flex items-center gap-1.5 px-3 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 active:scale-95 rounded-xl text-xs font-bold text-neutral-300 border border-neutral-700 transition"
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

                    {/* Timeline */}
                    <div className="mt-4">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-black uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                                <Clock size={13} /> Súmula Oficial de Golpes ({events.length})
                            </span>
                            <span className="text-[10px] text-neutral-500">Mais recentes primeiro</span>
                        </div>

                        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                            {events.length === 0 ? (
                                <div className="text-center py-6 text-neutral-600 text-xs italic bg-neutral-900/50 rounded-2xl border border-neutral-800/80">
                                    Nenhum golpe ou advertência registrado ainda.
                                </div>
                            ) : (
                                events.map(ev => {
                                    const isHome = ev.team === 'home';
                                    return (
                                        <div
                                            key={ev.id}
                                            className="bg-neutral-900/90 border border-neutral-800 rounded-xl p-2.5 flex items-center justify-between text-xs shadow-sm"
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono font-bold text-[11px] text-amber-400 w-11">{ev.time}</span>
                                                <span className={`w-2 h-2 rounded-full ${isHome ? 'bg-red-500' : 'bg-blue-500'}`}></span>
                                                <span className="font-bold text-neutral-200">{ev.player_name}</span>
                                            </div>
                                            <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${isHome ? 'bg-red-950 text-red-300 border border-red-800/50' : 'bg-blue-950 text-blue-300 border border-blue-800/50'}`}>
                                                {isHome ? homeName : awayName}
                                            </span>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                /* KATA JUDGING PANEL (WKF 2026: 7 Judges, 70% Tech, 30% Ath, drop 2 highest & 2 lowest) */
                <div className="p-3 max-w-4xl mx-auto space-y-4">
                    <div className="bg-neutral-900 rounded-2xl p-3 border border-amber-600/40">
                        <h3 className="text-xs font-black uppercase text-amber-400 mb-1 flex items-center gap-1.5">
                            <Award size={14} /> Painel de Avaliação de Kata (WKF 2026)
                        </h3>
                        <p className="text-[11px] text-neutral-400">
                            7 Juízes avaliam Desempenho Técnico (70%) e Atlético (30%). As 2 maiores e 2 menores notas de cada critério são eliminadas automaticamente.
                        </p>
                    </div>

                    {(['home', 'away'] as const).map(team => {
                        const isHome = team === 'home';
                        const fighterName = isHome ? homeName : awayName;
                        const scoreData = kataScores[team];
                        const calculated = calculateKataScore(scoreData.technical, scoreData.athletic);

                        return (
                            <div key={team} className={`bg-neutral-900/90 border-2 rounded-3xl p-4 shadow-xl ${isHome ? 'border-red-600/50' : 'border-blue-600/50'}`}>
                                <div className="flex items-center justify-between mb-3">
                                    <div>
                                        <span className={`text-[10px] font-black uppercase tracking-wider ${isHome ? 'text-red-400' : 'text-blue-400'}`}>
                                            {isHome ? 'Aka (Vermelho)' : 'Ao (Azul)'}
                                        </span>
                                        <h3 className="text-base font-black text-white">{fighterName}</h3>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-[10px] text-neutral-400 uppercase font-bold block">Nota Final</span>
                                        <span className="text-3xl font-black font-mono text-amber-400">{calculated.total}</span>
                                    </div>
                                </div>

                                {/* Technical Scores Row (7 Judges) */}
                                <div className="mb-3">
                                    <div className="flex justify-between text-[11px] font-bold text-neutral-300 mb-1">
                                        <span>Desempenho Técnico (70%):</span>
                                        <span className="text-amber-300">Soma (3 intermediárias): {calculated.techSum}</span>
                                    </div>
                                    <div className="grid grid-cols-7 gap-1">
                                        {scoreData.technical.map((val, idx) => (
                                            <div key={idx} className="text-center">
                                                <span className="text-[8px] text-neutral-500 uppercase block">J{idx + 1}</span>
                                                <input
                                                    type="number"
                                                    step="0.1"
                                                    min="5.0"
                                                    max="10.0"
                                                    value={val}
                                                    onChange={e => {
                                                        const newVal = parseFloat(e.target.value) || 0;
                                                        setKataScores(prev => {
                                                            const copy = [...prev[team].technical];
                                                            copy[idx] = newVal;
                                                            return { ...prev, [team]: { ...prev[team], technical: copy } };
                                                        });
                                                    }}
                                                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg py-1 text-center font-mono text-xs text-white focus:outline-none focus:border-amber-500"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Athletic Scores Row (7 Judges) */}
                                <div>
                                    <div className="flex justify-between text-[11px] font-bold text-neutral-300 mb-1">
                                        <span>Desempenho Atlético (30%):</span>
                                        <span className="text-amber-300">Soma (3 intermediárias): {calculated.athSum}</span>
                                    </div>
                                    <div className="grid grid-cols-7 gap-1">
                                        {scoreData.athletic.map((val, idx) => (
                                            <div key={idx} className="text-center">
                                                <span className="text-[8px] text-neutral-500 uppercase block">J{idx + 1}</span>
                                                <input
                                                    type="number"
                                                    step="0.1"
                                                    min="5.0"
                                                    max="10.0"
                                                    value={val}
                                                    onChange={e => {
                                                        const newVal = parseFloat(e.target.value) || 0;
                                                        setKataScores(prev => {
                                                            const copy = [...prev[team].athletic];
                                                            copy[idx] = newVal;
                                                            return { ...prev, [team]: { ...prev[team], athletic: copy } };
                                                        });
                                                    }}
                                                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg py-1 text-center font-mono text-xs text-white focus:outline-none focus:border-amber-500"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        );
                    })}

                    <button
                        onClick={() => {
                            const hCalc = calculateKataScore(kataScores.home.technical, kataScores.home.athletic);
                            const aCalc = calculateKataScore(kataScores.away.technical, kataScores.away.athletic);
                            const winner = parseFloat(hCalc.total) > parseFloat(aCalc.total)
                                ? `${homeName} vence por Nota Kata (${hCalc.total} x ${aCalc.total})`
                                : `${awayName} vence por Nota Kata (${aCalc.total} x ${hCalc.total})`;
                            setFinishReason(winner);
                            setShowFinishModal(true);
                        }}
                        className="w-full py-3 bg-red-600 hover:bg-red-500 active:scale-95 rounded-2xl font-black text-xs uppercase tracking-wider text-white shadow-xl transition"
                    >
                        Encerrar Disputa de Kata
                    </button>
                </div>
            )}

            {/* Finish Match Modal */}
            {showFinishModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-neutral-900 border-2 border-neutral-700 rounded-3xl p-5 w-full max-w-sm shadow-2xl animate-in zoom-in-95">
                        <div className="text-center mb-3">
                            <Swords size={28} className="mx-auto text-amber-400 mb-1" />
                            <h3 className="text-base font-black text-white uppercase">Encerrar Súmula de Karatê</h3>
                            <p className="text-xs text-neutral-400 mt-1">{determineWinnerAdvice()}</p>
                        </div>

                        <div className="bg-neutral-950/80 rounded-2xl p-3 border border-neutral-800 mb-3 text-xs space-y-1.5">
                            <div className="flex justify-between font-bold text-neutral-300">
                                <span>{homeName}:</span>
                                <span>{points.home} pts {senshu === 'home' && '(Senshu 🥇)'}</span>
                            </div>
                            <div className="flex justify-between font-bold text-neutral-300">
                                <span>{awayName}:</span>
                                <span>{points.away} pts {senshu === 'away' && '(Senshu 🥇)'}</span>
                            </div>
                        </div>

                        <label className="text-[10px] font-black uppercase text-neutral-400 mb-1 block">Motivo / Decisão:</label>
                        <select
                            value={finishReason}
                            onChange={e => setFinishReason(e.target.value)}
                            className="w-full bg-neutral-950 border border-neutral-700 rounded-xl p-2.5 text-xs text-white mb-4 focus:outline-none focus:border-red-500"
                        >
                            <option value="Diferença de 8 Pontos (Superioridade Técnica)">Diferença de 8 Pontos (Superioridade Técnica)</option>
                            <option value="Pontos no Fim do Tempo">Pontos no Fim do Tempo</option>
                            <option value="Senshu (Primeiro Ponto sem Oposição)">Senshu (Primeiro Ponto sem Oposição)</option>
                            <option value="Maior Número de Ippons (Desempate)">Maior Número de Ippons (Desempate)</option>
                            <option value="Maior Número de Waza-aris (Desempate)">Maior Número de Waza-aris (Desempate)</option>
                            <option value="Decisão dos Árbitros (Hantei)">Decisão dos Árbitros (Hantei)</option>
                            <option value="Hansoku (Desclassificação da Luta)">Hansoku (Desclassificação da Luta)</option>
                            <option value="Shikkaku (Expulsão do Torneio)">Shikkaku (Expulsão do Torneio)</option>
                            <option value="Kiken (Desistência / Não comparecimento)">Kiken (Desistência / Não comparecimento)</option>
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
