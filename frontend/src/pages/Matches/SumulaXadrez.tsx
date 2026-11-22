import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft, Award, Clock, AlertOctagon, RefreshCw, Undo2,
    ShieldAlert, Swords, Flag, Settings, Play, Pause, CheckCircle2,
    ChevronRight, BookOpen, AlertCircle
} from 'lucide-react';
import api from '../../services/api';
import { useOfflineResilience } from '../../hooks/useOfflineResilience';

interface ChessMove {
    moveNumber: number;
    white: string;
    black: string;
    whiteTime?: string;
    blackTime?: string;
}

export function SumulaXadrez() {
    const { id } = useParams();
    const navigate = useNavigate();

    // Loading & Match Data
    const [loading, setLoading] = useState(true);
    const [matchData, setMatchData] = useState<any>(null);
    const [serverTimerLoaded, setServerTimerLoaded] = useState(false);

    // Chess Time Controls (FIDE Standards)
    // Clássico (90 min + 30s), Rápido (15 min + 10s), Blitz (3 min + 2s), Bullet (1 min)
    const [timeControlName, setTimeControlName] = useState('Rápido (15 min + 10s)');
    const [baseSeconds, setBaseSeconds] = useState(900); // 15 min = 900s
    const [incrementSeconds, setIncrementSeconds] = useState(10); // +10s per move

    // Dual Chess Clocks
    const [whiteTime, setWhiteTime] = useState(900);
    const [blackTime, setBlackTime] = useState(900);
    const [activeTurn, setActiveTurn] = useState<'white' | 'black' | 'paused'>('paused');
    const [finished, setFinished] = useState(false);
    const [showSettings, setShowSettings] = useState(false);

    // Moves & Scoresheet History
    const [moves, setMoves] = useState<ChessMove[]>([]);
    const [currentInput, setCurrentInput] = useState('');
    const [boardNumber, setBoardNumber] = useState('Mesa 1');
    const [roundNumber, setRoundNumber] = useState('1ª Rodada');

    // FIDE Illegal Moves Counter
    const [illegalMoves, setIllegalMoves] = useState({ white: 0, black: 0 });

    // Modals
    const [showFinishModal, setShowFinishModal] = useState(false);
    const [chessResult, setChessResult] = useState<'1-0' | '0-1' | '1/2-1/2'>('1-0');
    const [decisionMethod, setDecisionMethod] = useState('Xeque-mate');
    const [arbiterNotes, setArbiterNotes] = useState('');

    // Resilience Shield
    const { isOnline, pendingCount, addToQueue, registerSystemEvent } = useOfflineResilience(id, 'Xadrez', async (action, data) => {
        let url = '';
        switch (action) {
            case 'event': url = `/admin/matches/${id}/events`; break;
            case 'finish': url = `/admin/matches/${id}/finish`; break;
            case 'patch_match': url = `/admin/matches/${id}`; return await api.patch(url, data);
        }
        if (url) return await api.post(url, data);
    });

    const stateRef = useRef({ whiteTime, blackTime, activeTurn, moves, finished, matchData });
    useEffect(() => {
        stateRef.current = { whiteTime, blackTime, activeTurn, moves, finished, matchData };
    }, [whiteTime, blackTime, activeTurn, moves, finished, matchData]);

    const playBeep = (freq = 600, duration = 0.25) => {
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
                        setWhiteTime(st.whiteTime !== undefined ? st.whiteTime : 900);
                        setBlackTime(st.blackTime !== undefined ? st.blackTime : 900);
                        setActiveTurn(st.activeTurn || 'paused');
                        if (st.timeControlName) setTimeControlName(st.timeControlName);
                        if (st.baseSeconds) setBaseSeconds(st.baseSeconds);
                        if (st.incrementSeconds !== undefined) setIncrementSeconds(st.incrementSeconds);
                        setServerTimerLoaded(true);
                    }
                    if (data.match.match_details?.chess?.moves) {
                        setMoves(data.match.match_details.chess.moves);
                    }
                    if (data.match.match_details?.chess?.illegalMoves) {
                        setIllegalMoves(data.match.match_details.chess.illegalMoves);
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

    // Chess Clocks Interval
    useEffect(() => {
        let interval: any = null;
        if (activeTurn !== 'paused' && !finished) {
            interval = setInterval(() => {
                if (activeTurn === 'white') {
                    setWhiteTime(t => {
                        if (t <= 1) {
                            setActiveTurn('paused');
                            setFinished(true);
                            playBeep(350, 1.2);
                            setChessResult('0-1');
                            setDecisionMethod('Tempo Esgotado (Queda de Seta das Brancas)');
                            alert(`⌛ TEMPO ESGOTADO! As Brancas perderam pelo tempo. Vitória das Negras (0-1).`);
                            return 0;
                        }
                        return t - 1;
                    });
                } else if (activeTurn === 'black') {
                    setBlackTime(t => {
                        if (t <= 1) {
                            setActiveTurn('paused');
                            setFinished(true);
                            playBeep(350, 1.2);
                            setChessResult('1-0');
                            setDecisionMethod('Tempo Esgotado (Queda de Seta das Negras)');
                            alert(`⌛ TEMPO ESGOTADO! As Negras perderam pelo tempo. Vitória das Brancas (1-0).`);
                            return 0;
                        }
                        return t - 1;
                    });
                }
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [activeTurn, finished]);

    // Server Sync
    useEffect(() => {
        if (!id || !isOnline || finished) return;
        const pingInterval = setInterval(async () => {
            const { whiteTime: wt, blackTime: bt, activeTurn: at, moves: mv, matchData: md } = stateRef.current;
            if (!md) return;
            try {
                addToQueue('patch_match', {
                    match_details: {
                        ...md.match_details,
                        sync_timer: {
                            whiteTime: wt,
                            blackTime: bt,
                            activeTurn: at,
                            timeControlName,
                            baseSeconds,
                            incrementSeconds,
                            updated_at: Date.now()
                        },
                        chess: {
                            moves: mv,
                            illegalMoves,
                            boardNumber,
                            roundNumber
                        }
                    }
                });
            } catch (e) { }
        }, 5000);
        return () => clearInterval(pingInterval);
    }, [id, isOnline, finished, timeControlName, baseSeconds, incrementSeconds, illegalMoves, boardNumber, roundNumber]);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    // Preset Time Controls
    const presetTimeControls = [
        { name: 'Rápido (15 min + 10s)', base: 900, inc: 10 },
        { name: 'Rápido (10 min + 5s)', base: 600, inc: 5 },
        { name: 'Blitz (3 min + 2s)', base: 180, inc: 2 },
        { name: 'Blitz (5 min)', base: 300, inc: 0 },
        { name: 'Clássico (90 min + 30s)', base: 5400, inc: 30 },
        { name: 'Clássico (60 min)', base: 3600, inc: 0 },
    ];

    const handleSelectTimeControl = (tc: typeof presetTimeControls[0]) => {
        setTimeControlName(tc.name);
        setBaseSeconds(tc.base);
        setIncrementSeconds(tc.inc);
        setWhiteTime(tc.base);
        setBlackTime(tc.base);
        setActiveTurn('paused');
        setShowSettings(false);
    };

    // Hit Chess Clock (Switch Player Turn + Add Increment)
    const handleHitClock = (player: 'white' | 'black') => {
        if (finished) return;
        triggerHaptic();
        playBeep(player === 'white' ? 700 : 500, 0.15);

        if (player === 'white') {
            // White hits clock: Add increment to white, switch turn to Black!
            setWhiteTime(t => t + incrementSeconds);
            setActiveTurn('black');
        } else {
            // Black hits clock: Add increment to black, switch turn to White!
            setBlackTime(t => t + incrementSeconds);
            setActiveTurn('white');
        }
    };

    // Register Algebraic Move (ex: "e4", "Nf3", "O-O", etc.)
    const handleAddMove = (moveNotation: string) => {
        const clean = moveNotation.trim();
        if (!clean) return;
        triggerHaptic(30);

        setMoves(prev => {
            const lastMove = prev[prev.length - 1];
            if (!lastMove || (lastMove.white && lastMove.black)) {
                // New move number! White plays
                const nextNum = (lastMove?.moveNumber || 0) + 1;
                return [...prev, {
                    moveNumber: nextNum,
                    white: clean,
                    black: '',
                    whiteTime: formatTime(whiteTime)
                }];
            } else {
                // Current move number: Black plays
                const updated = [...prev];
                updated[updated.length - 1] = {
                    ...lastMove,
                    black: clean,
                    blackTime: formatTime(blackTime)
                };
                return updated;
            }
        });

        setCurrentInput('');

        addToQueue('event', {
            event_type: 'chess_move',
            team_id: null,
            minute: formatTime(whiteTime),
            value: 0,
            metadata: { notation: clean }
        });
    };

    // Register FIDE Illegal Move
    const handleRegisterIllegalMove = (player: 'white' | 'black') => {
        triggerHaptic(80);
        const opp = player === 'white' ? 'black' : 'white';
        const nextCount = illegalMoves[player] + 1;
        setIllegalMoves(p => ({ ...p, [player]: nextCount }));

        // 1st Illegal Move: Official FIDE warning + adds 2 minutes to opponent
        if (nextCount === 1) {
            playBeep(400, 0.5);
            if (opp === 'white') setWhiteTime(t => t + 120); else setBlackTime(t => t + 120);
            alert(`⚠️ 1º LANCE ILEGAL (${player === 'white' ? 'Brancas' : 'Negras'})! Advertência formal registrada e +2 minutos creditados ao relógio do oponente.`);
        } else if (nextCount >= 2) {
            // 2nd Illegal Move: Loss of the game!
            setActiveTurn('paused');
            setFinished(true);
            playBeep(300, 1.5);
            const res = player === 'white' ? '0-1' : '1-0';
            setChessResult(res);
            setDecisionMethod(`2º Lance Ilegal (${player === 'white' ? 'Brancas' : 'Negras'}) - Perda da Partida`);
            alert(`🛑 2º LANCE ILEGAL! Conforme regra oficial FIDE, o 2º lance ilegal acarreta perda da partida. Resultado: ${res}.`);
        }

        addToQueue('event', {
            event_type: 'illegal_move',
            team_id: null,
            minute: formatTime(whiteTime),
            value: 0,
            metadata: { player, count: nextCount }
        });
    };

    // Quick Keypad Buttons for Chess Notation
    const quickKeys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', '1', '2', '3', '4', '5', '6', '7', '8', 'R', 'D', 'T', 'B', 'C', 'x', '+', '#', 'O-O', 'O-O-O', '=D'];

    // Undo Last Move
    const handleUndoMove = () => {
        if (moves.length === 0) return;
        setMoves(prev => {
            const last = prev[prev.length - 1];
            if (last.black) {
                const updated = [...prev];
                updated[updated.length - 1] = { ...last, black: '', blackTime: undefined };
                return updated;
            } else {
                return prev.slice(0, -1);
            }
        });
    };

    // Confirm Finish
    const handleConfirmFinish = async () => {
        registerSystemEvent('match_end', `Xadrez: ${chessResult} (${decisionMethod})`);
        const homeScoreVal = chessResult === '1-0' ? 1 : chessResult === '1/2-1/2' ? 0.5 : 0;
        const awayScoreVal = chessResult === '0-1' ? 1 : chessResult === '1/2-1/2' ? 0.5 : 0;

        await addToQueue('finish', {
            home_score: Math.round(homeScoreVal * 10), // Standard format (e.g. 10 x 0, 5 x 5, 0 x 10)
            away_score: Math.round(awayScoreVal * 10),
            match_details: {
                ...matchData?.match_details,
                chess: {
                    result: chessResult,
                    decision_method: decisionMethod,
                    board_number: boardNumber,
                    round_number: roundNumber,
                    time_control: timeControlName,
                    moves_count: moves.length,
                    moves,
                    illegal_moves: illegalMoves,
                    white_remaining: formatTime(whiteTime),
                    black_remaining: formatTime(blackTime),
                    arbiter_notes: arbiterNotes
                }
            }
        });
        navigate(-1);
    };

    if (loading || !matchData) {
        return (
            <div className="min-h-screen bg-neutral-950 flex flex-col items-center justify-center text-white p-4">
                <RefreshCw size={36} className="animate-spin text-amber-500 mb-3" />
                <span className="font-bold text-sm tracking-widest uppercase">Carregando Súmula de Xadrez...</span>
            </div>
        );
    }

    const whitePlayerName = matchData.home_team?.name || 'Jogador de Brancas';
    const blackPlayerName = matchData.away_team?.name || 'Jogador de Negras';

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
            <div className="bg-gradient-to-r from-stone-900 via-neutral-900 to-stone-900 border-b border-stone-800 px-3 py-2.5 sticky top-0 z-40 flex items-center justify-between shadow-xl">
                <button onClick={() => navigate(-1)} className="p-2 bg-stone-800/80 hover:bg-stone-700 active:scale-95 rounded-xl transition border border-stone-700/50">
                    <ArrowLeft size={18} />
                </button>
                <div className="text-center">
                    <div className="flex items-center justify-center gap-1.5">
                        <Award size={15} className="text-amber-400" />
                        <span className="text-xs font-black tracking-wider uppercase bg-gradient-to-r from-amber-400 to-yellow-200 bg-clip-text text-transparent">
                            Súmula de Xadrez (FIDE / CBX)
                        </span>
                    </div>
                    <span className="text-[10px] font-bold text-stone-400">{timeControlName}</span>
                </div>
                <button
                    onClick={() => setShowSettings(!showSettings)}
                    className="p-2 bg-stone-800/80 hover:bg-stone-700 active:scale-95 rounded-xl transition border border-stone-700/50 text-stone-300"
                    title="Configurações de Ritmo e Mesa"
                >
                    <Settings size={18} />
                </button>
            </div>

            {/* Settings Drawer */}
            {showSettings && (
                <div className="bg-stone-900 border-b border-amber-600/40 p-3 mx-2 my-2 rounded-2xl shadow-2xl backdrop-blur animate-in fade-in slide-in-from-top-2">
                    <div className="text-xs font-black text-amber-400 uppercase mb-2 flex items-center gap-1.5">
                        <Settings size={13} /> Ritmo de Jogo & Dados da Mesa
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 mb-3">
                        {presetTimeControls.map((tc, idx) => (
                            <button
                                key={idx}
                                onClick={() => handleSelectTimeControl(tc)}
                                className={`text-[10px] font-bold py-2 px-2 rounded-xl border transition text-left ${timeControlName === tc.name ? 'bg-amber-600 text-white border-amber-400' : 'bg-stone-800 text-stone-300 border-stone-700'}`}
                            >
                                {tc.name}
                            </button>
                        ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="text-[9px] uppercase text-stone-400 block mb-0.5">Identificação da Mesa:</label>
                            <input
                                type="text"
                                value={boardNumber}
                                onChange={e => setBoardNumber(e.target.value)}
                                className="w-full bg-stone-950 border border-stone-700 rounded-lg px-2 py-1 text-xs text-white"
                            />
                        </div>
                        <div>
                            <label className="text-[9px] uppercase text-stone-400 block mb-0.5">Rodada:</label>
                            <input
                                type="text"
                                value={roundNumber}
                                onChange={e => setRoundNumber(e.target.value)}
                                className="w-full bg-stone-950 border border-stone-700 rounded-lg px-2 py-1 text-xs text-white"
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Dual Chess Clock Display (Mobile Touch Friendly) */}
            <div className="p-3 max-w-4xl mx-auto">
                <div className="grid grid-cols-2 gap-2.5 mb-3">
                    {/* Brancas (White Clock) */}
                    <div
                        onClick={() => { if (activeTurn === 'white') handleHitClock('white'); }}
                        className={`rounded-3xl p-3 border-2 transition-all flex flex-col justify-between shadow-xl cursor-pointer relative overflow-hidden ${activeTurn === 'white'
                            ? 'bg-neutral-800 border-amber-400 scale-[1.02] shadow-amber-500/20 ring-2 ring-amber-500/40'
                            : 'bg-neutral-900 border-neutral-700 opacity-80'
                            }`}
                    >
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">♔ BRANCAS</span>
                            {activeTurn === 'white' && (
                                <span className="text-[9px] font-black px-1.5 py-0.5 bg-amber-500 text-black rounded-full uppercase animate-pulse">
                                    Vez de Jogar
                                </span>
                            )}
                        </div>
                        <h2 className="text-sm font-black text-white truncate mt-1">{whitePlayerName}</h2>

                        <div className="text-center my-3">
                            <div className={`text-5xl sm:text-6xl font-black font-mono tracking-tight ${whiteTime <= 30 && whiteTime > 0 ? 'text-red-500 animate-pulse' : 'text-white'}`}>
                                {formatTime(whiteTime)}
                            </div>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-stone-400 pt-1 border-t border-neutral-700">
                            <span>+{incrementSeconds}s/lance</span>
                            <span className={illegalMoves.white > 0 ? 'text-red-400 font-bold' : ''}>
                                {illegalMoves.white} Ilegal
                            </span>
                        </div>
                    </div>

                    {/* Negras (Black Clock) */}
                    <div
                        onClick={() => { if (activeTurn === 'black') handleHitClock('black'); }}
                        className={`rounded-3xl p-3 border-2 transition-all flex flex-col justify-between shadow-xl cursor-pointer relative overflow-hidden ${activeTurn === 'black'
                            ? 'bg-neutral-900 border-amber-400 scale-[1.02] shadow-amber-500/20 ring-2 ring-amber-500/40'
                            : 'bg-black border-neutral-800 opacity-80'
                            }`}
                    >
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-stone-400">♚ NEGRAS</span>
                            {activeTurn === 'black' && (
                                <span className="text-[9px] font-black px-1.5 py-0.5 bg-amber-500 text-black rounded-full uppercase animate-pulse">
                                    Vez de Jogar
                                </span>
                            )}
                        </div>
                        <h2 className="text-sm font-black text-white truncate mt-1">{blackPlayerName}</h2>

                        <div className="text-center my-3">
                            <div className={`text-5xl sm:text-6xl font-black font-mono tracking-tight ${blackTime <= 30 && blackTime > 0 ? 'text-red-500 animate-pulse' : 'text-stone-300'}`}>
                                {formatTime(blackTime)}
                            </div>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-stone-400 pt-1 border-t border-neutral-800">
                            <span>+{incrementSeconds}s/lance</span>
                            <span className={illegalMoves.black > 0 ? 'text-red-400 font-bold' : ''}>
                                {illegalMoves.black} Ilegal
                            </span>
                        </div>
                    </div>
                </div>

                {/* Clock Controls Bar */}
                <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-2.5 mb-3 flex items-center justify-between gap-2 shadow">
                    <div className="flex items-center gap-1.5">
                        <button
                            onClick={() => {
                                triggerHaptic();
                                if (activeTurn === 'paused') {
                                    // Start with White's turn
                                    setActiveTurn('white');
                                } else {
                                    setActiveTurn('paused');
                                }
                            }}
                            disabled={finished}
                            className={`py-2 px-3 rounded-xl text-xs font-black uppercase flex items-center gap-1 transition ${activeTurn !== 'paused' ? 'bg-amber-600 text-white' : 'bg-emerald-600 text-white'}`}
                        >
                            {activeTurn !== 'paused' ? <><Pause size={13} /> Pausar Relógio</> : <><Play size={13} /> Iniciar Relógio</>}
                        </button>

                        <button
                            onClick={() => {
                                setWhiteTime(baseSeconds);
                                setBlackTime(baseSeconds);
                                setActiveTurn('paused');
                                setFinished(false);
                            }}
                            className="p-2 bg-stone-800 hover:bg-stone-700 active:scale-95 rounded-xl text-stone-300 border border-stone-700"
                            title="Reiniciar Relógios"
                        >
                            <RefreshCw size={14} />
                        </button>
                    </div>

                    {/* FIDE Illegal Move Trackers */}
                    <div className="flex gap-1.5">
                        <button
                            onClick={() => handleRegisterIllegalMove('white')}
                            className="text-[9px] font-black uppercase py-1.5 px-2 bg-neutral-800 hover:bg-neutral-700 text-amber-400 rounded-lg border border-neutral-700"
                            title="Registrar Lance Ilegal das Brancas"
                        >
                            ⚠️ Ilegal Brancas
                        </button>
                        <button
                            onClick={() => handleRegisterIllegalMove('black')}
                            className="text-[9px] font-black uppercase py-1.5 px-2 bg-neutral-800 hover:bg-neutral-700 text-stone-400 rounded-lg border border-neutral-700"
                            title="Registrar Lance Ilegal das Negras"
                        >
                            ⚠️ Ilegal Negras
                        </button>
                    </div>
                </div>

                {/* Move Input & Quick Keypad */}
                <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-3 mb-3 shadow-lg">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-black uppercase text-amber-400 flex items-center gap-1.5">
                            <BookOpen size={13} /> Registro de Lances (Notação Algébrica)
                        </span>
                        <span className="text-[10px] text-stone-400">
                            Lance atual: #{moves.length + 1} ({moves[moves.length - 1]?.black ? 'Brancas' : moves.length > 0 ? 'Negras' : 'Brancas'})
                        </span>
                    </div>

                    {/* Input Field + Add */}
                    <div className="flex gap-2 mb-2.5">
                        <input
                            type="text"
                            placeholder="Ex: e4, Cf3, O-O, Bxe7, d8=D# ..."
                            value={currentInput}
                            onChange={e => setCurrentInput(e.target.value)}
                            onKeyDown={e => {
                                if (e.key === 'Enter') {
                                    handleAddMove(currentInput);
                                }
                            }}
                            className="flex-1 bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-stone-600 focus:outline-none focus:border-amber-500"
                        />
                        <button
                            onClick={() => handleAddMove(currentInput)}
                            className="px-4 py-2 bg-amber-600 hover:bg-amber-500 active:scale-95 rounded-xl font-black text-xs uppercase text-white shadow transition"
                        >
                            Anotar
                        </button>
                        <button
                            onClick={handleUndoMove}
                            disabled={moves.length === 0}
                            className="p-2 bg-stone-800 hover:bg-stone-700 disabled:opacity-30 active:scale-95 rounded-xl text-stone-300 border border-stone-700"
                            title="Desfazer Último Lance"
                        >
                            <Undo2 size={16} />
                        </button>
                    </div>

                    {/* Quick Touch Keypad for Fast Entry */}
                    <div className="flex flex-wrap gap-1">
                        {quickKeys.map(k => (
                            <button
                                key={k}
                                onClick={() => setCurrentInput(prev => prev + k)}
                                className="px-2.5 py-1.5 bg-stone-800 hover:bg-stone-700 active:scale-95 rounded-lg text-xs font-bold font-mono text-stone-200 border border-stone-700 shadow-sm"
                            >
                                {k}
                            </button>
                        ))}
                        <button
                            onClick={() => setCurrentInput('')}
                            className="px-2.5 py-1.5 bg-stone-950 hover:bg-stone-900 active:scale-95 rounded-lg text-xs font-bold text-red-400 border border-stone-800"
                        >
                            Limpar
                        </button>
                    </div>
                </div>

                {/* Official Scoresheet Table (Planilha Oficial de Xadrez) */}
                <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-3 shadow-lg">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-black uppercase text-amber-400">
                            Planilha de Jogo ({moves.length} lances)
                        </span>
                        <div className="flex items-center gap-3 text-[10px] text-stone-400">
                            <span>{boardNumber}</span> • <span>{roundNumber}</span>
                        </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto pr-1">
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="text-stone-500 text-[10px] uppercase border-b border-stone-800">
                                    <th className="w-12 py-1 text-center">#</th>
                                    <th className="py-1 text-left px-2">Brancas ({whitePlayerName})</th>
                                    <th className="py-1 text-left px-2">Negras ({blackPlayerName})</th>
                                </tr>
                            </thead>
                            <tbody>
                                {moves.length === 0 ? (
                                    <tr>
                                        <td colSpan={3} className="py-6 text-center text-stone-600 text-xs italic">
                                            Nenhum lance anotado ainda. Digite ou use o teclado acima.
                                        </td>
                                    </tr>
                                ) : (
                                    moves.map(m => (
                                        <tr key={m.moveNumber} className="border-b border-stone-800/40 hover:bg-stone-800/30">
                                            <td className="py-1 text-center font-bold font-mono text-amber-400">{m.moveNumber}.</td>
                                            <td className="py-1 px-2 font-mono font-bold text-white">
                                                {m.white} <span className="text-[9px] text-stone-500 font-normal">{m.whiteTime}</span>
                                            </td>
                                            <td className="py-1 px-2 font-mono font-bold text-stone-300">
                                                {m.black} <span className="text-[9px] text-stone-500 font-normal">{m.blackTime}</span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Action Bar (Official Result & Closure) */}
                <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-stone-800">
                    <div className="text-xs text-stone-400">
                        Resultado: <span className="font-bold text-white font-mono">{chessResult}</span>
                    </div>
                    <button
                        onClick={() => setShowFinishModal(true)}
                        className="flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-500 active:scale-95 rounded-xl text-xs font-black uppercase text-white shadow-lg transition"
                    >
                        <Flag size={14} /> Assinar e Fechar Súmula
                    </button>
                </div>
            </div>

            {/* Finish & Sign Modal (Official FIDE Closure) */}
            {showFinishModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-stone-900 border-2 border-amber-600 rounded-3xl p-5 w-full max-w-sm shadow-2xl animate-in zoom-in-95">
                        <div className="text-center mb-3">
                            <Award size={28} className="mx-auto text-amber-400 mb-1" />
                            <h3 className="text-base font-black text-white uppercase">Homologação da Súmula (Xadrez)</h3>
                            <p className="text-xs text-stone-400 mt-0.5">Confirmação oficial do árbitro e jogadores</p>
                        </div>

                        {/* Result Selector: 1-0, 0-1, 1/2-1/2 */}
                        <label className="text-[10px] font-black uppercase text-stone-400 mb-1 block">Resultado da Partida:</label>
                        <div className="grid grid-cols-3 gap-2 mb-3">
                            {[
                                { val: '1-0' as const, label: '1 - 0 (Brancas)' },
                                { val: '1/2-1/2' as const, label: '½ - ½ (Tablas)' },
                                { val: '0-1' as const, label: '0 - 1 (Negras)' },
                            ].map(res => (
                                <button
                                    key={res.val}
                                    onClick={() => setChessResult(res.val)}
                                    className={`py-2 px-1 text-xs font-black font-mono rounded-xl border text-center transition ${chessResult === res.val ? 'bg-amber-600 text-white border-amber-400 shadow-md' : 'bg-stone-950 text-stone-300 border-stone-700 hover:bg-stone-800'}`}
                                >
                                    {res.label}
                                </button>
                            ))}
                        </div>

                        {/* Decision Method */}
                        <label className="text-[10px] font-black uppercase text-stone-400 mb-1 block">Forma de Desfecho (Regulamento FIDE):</label>
                        <select
                            value={decisionMethod}
                            onChange={e => setDecisionMethod(e.target.value)}
                            className="w-full bg-stone-950 border border-stone-700 rounded-xl p-2.5 text-xs text-white mb-3 focus:outline-none focus:border-amber-500"
                        >
                            <option value="Xeque-mate">Xeque-mate (Checkmate)</option>
                            <option value="Abandono / Desistência">Abandono / Desistência (Resignation)</option>
                            <option value="Queda de Seta (Tempo Esgotado)">Queda de Seta (Tempo Esgotado)</option>
                            <option value="Empate por Acordo Mútuo">Empate por Acordo Mútuo (Agreement)</option>
                            <option value="Empate por Afogamento">Empate por Afogamento (Stalemate)</option>
                            <option value="Empate por Repetição Tripla">Empate por Repetição Tripla</option>
                            <option value="Empate por Regra dos 50 Lances">Empate por Regra dos 50 Lances</option>
                            <option value="Empate por Insuficiência Material">Empate por Insuficiência Material</option>
                            <option value="Vitória por W.O.">Vitória por W.O. (Ausência / Atraso)</option>
                            <option value="Desclassificação (2º Lance Ilegal / Celular)">Desclassificação (2º Lance Ilegal / Celular)</option>
                        </select>

                        {/* Arbiter Notes */}
                        <label className="text-[10px] font-black uppercase text-stone-400 mb-1 block">Relatório do Árbitro / Observações:</label>
                        <textarea
                            placeholder="Anotações do árbitro, irregularidades ou recursos..."
                            value={arbiterNotes}
                            onChange={e => setArbiterNotes(e.target.value)}
                            rows={2}
                            className="w-full bg-stone-950 border border-stone-700 rounded-xl p-2 text-xs text-white mb-4 focus:outline-none focus:border-amber-500"
                        />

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
                                Homologar Súmula
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
