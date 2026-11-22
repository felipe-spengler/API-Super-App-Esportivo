<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\GameMatch;
use App\Models\Team;
use App\Models\User;
use App\Models\MatchSet;
use Illuminate\Support\Facades\DB;

class MatchOperationController extends Controller
{
    // RETORNA DADOS COMPLETOS PARA A SÚMULA (Players, histórico, sets, etc)
    public function show($id)
    {
        $match = GameMatch::findOrFail($id);

        // 1. CARREGAR JOGADORES FILTRADOS POR CAMPEONATO (Evitar vazamento de outros campeonatos)
        $champId = $match->championship_id;
        $match->load([
            'homeTeam.players' => function ($q) use ($champId) {
                $q->where('team_players.championship_id', $champId);
            },
            'awayTeam.players' => function ($q) use ($champId) {
                $q->where('team_players.championship_id', $champId);
            },
            'championship.sport',
            'events.player',
            'events.team',
            'sets'
        ]);

        $details = $match->match_details ?? [];

        // 2. BUSCAR POSIÇÕES (Para Participação)
        $positions = DB::table('match_positions')
            ->where('game_match_id', $match->id)
            ->get();

        // 3. CALCULAR HORÁRIOS DOS SETS (Via Events created_at)
        $setTimes = [];
        foreach ($match->events as $event) {
            $p = $event->period;
            if (!$p) continue;
            
            // Normalize period to set number if possible (e.g. "1º Set" -> 1)
            $setNum = null;
            if (preg_match('/(\d+)/', $p, $matches)) {
                $setNum = (int)$matches[1];
            }
            if (!$setNum) continue;

            if (!isset($setTimes[$setNum])) {
                $setTimes[$setNum] = ['start' => null, 'end' => null];
            }

            $createdAt = $event->created_at;
            
            // Se for início de período, é o start definitivo
            if ($event->event_type === 'period_start' || $event->event_type === 'match_start') {
                $setTimes[$setNum]['start'] = $createdAt;
            } 
            // Se for fim de período, é o end definitivo
            elseif ($event->event_type === 'period_end' || $event->event_type === 'match_end') {
                $setTimes[$setNum]['end'] = $createdAt;
            }
            // Fallback: Earliest and Latest
            else {
                if (!$setTimes[$setNum]['start'] || $createdAt->lt($setTimes[$setNum]['start'])) {
                    $setTimes[$setNum]['start'] = $createdAt;
                }
                if (!$setTimes[$setNum]['end'] || $createdAt->gt($setTimes[$setNum]['end'])) {
                    $setTimes[$setNum]['end'] = $createdAt;
                }
            }
        }

        if (!isset($details['events'])) {
            $details['events'] = [];
        }

        // Otimização: Cache de números de camisa do campeonato atual
        $rosterNumbers = DB::table('team_players')
            ->where('championship_id', $champId)
            ->get()
            ->groupBy(['team_id', 'user_id']);

        // Se houver eventos na tabela MatchEvent, eles são a fonte de verdade
        // Tipos internos de auditoria nunca devem aparecer na página pública
        $auditTypes = ['system_error', 'user_action', 'user_action_blocked', 'timer_control', 'voice_input'];

        $eventLabels = [
            'goal' => ['label' => 'Gol', 'icon' => '⚽'],
            'yellow_card' => ['label' => 'Cartão Amarelo', 'icon' => '🟨'],
            'red_card' => ['label' => 'Cartão Vermelho', 'icon' => '🟥'],
            'blue_card' => ['label' => 'Cartão Azul', 'icon' => '🟦'],
            'foul' => ['label' => 'Falta', 'icon' => '🚩'],
            'assist' => ['label' => 'Assistência', 'icon' => '👟'],
            'mvp' => ['label' => 'Craque do Jogo', 'icon' => '⭐'],
            'timeout' => ['label' => 'Tempo Técnico', 'icon' => '⏱️'],
            'shootout_goal' => ['label' => 'Pênalti (Gol)', 'icon' => '⚽'],
            'shootout_miss' => ['label' => 'Pênalti (Erro)', 'icon' => '❌'],
            'penalty_goal' => ['label' => 'Pênalti (Gol)', 'icon' => '⚽'],
            'match_start' => ['label' => 'Início da Partida', 'icon' => '🏁'],
            'match_end' => ['label' => 'Fim de Jogo', 'icon' => '🛑'],
            'period_start' => ['label' => 'Início de Período', 'icon' => '▶️'],
            'period_end' => ['label' => 'Fim de Período', 'icon' => '⏸️'],
            'point' => ['label' => 'Ponto', 'icon' => '🏐'],
            'ace' => ['label' => 'Ponto de Saque (Ace)', 'icon' => '🏐'],
            'block' => ['label' => 'Ponto de Bloqueio', 'icon' => '🤚'],
            'ataque' => ['label' => 'Ponto de Ataque', 'icon' => '💥'],
            'bloqueio' => ['label' => 'Ponto de Bloqueio', 'icon' => '🤚'],
            'saque' => ['label' => 'Ponto de Saque (Ace)', 'icon' => '🏐'],
            'side_switch' => ['label' => 'Troca de Lado de Quadra', 'icon' => '🔄'],
            'service_order_fault' => ['label' => 'Falta de Ordem de Saque', 'icon' => '⚠️'],
            'double_fault' => ['label' => 'Falta Dupla (Rally Repetido)', 'icon' => '🤝'],
            'delay_warning' => ['label' => 'Advertência por Retardamento', 'icon' => '🟨'],
            'delay_penalty' => ['label' => 'Penalidade por Retardamento', 'icon' => '🟥'],
            'medical_timeout' => ['label' => 'Atendimento Médico (5 min)', 'icon' => '🚑'],
            'team_incomplete' => ['label' => 'Equipe Incompleta', 'icon' => '🛑'],
            // Jiu-Jitsu
            'takedown' => ['label' => 'Queda (2 pts)', 'icon' => '🥋'],
            'guard_pass' => ['label' => 'Passagem de Guarda (3 pts)', 'icon' => '🥋'],
            'mount' => ['label' => 'Montada (4 pts)', 'icon' => '🥋'],
            'back_control' => ['label' => 'Pegada pelas Costas (4 pts)', 'icon' => '🥋'],
            'knee_on_belly' => ['label' => 'Joelho na Barriga (2 pts)', 'icon' => '🥋'],
            'sweep' => ['label' => 'Raspagem (2 pts)', 'icon' => '🥋'],
            'advantage' => ['label' => 'Vantagem', 'icon' => '⭐'],
            'penalty' => ['label' => 'Punição', 'icon' => '⚠️'],
            'submission' => ['label' => 'Finalização', 'icon' => '🔒'],
            'submission_attempt' => ['label' => 'Tentativa de Finalização', 'icon' => '⚡'],
            // Judô
            'ippon' => ['label' => 'Ippon (Vitória Imediata)', 'icon' => '🥋'],
            'wazaari' => ['label' => 'Waza-ari', 'icon' => '🥋'],
            'yuko' => ['label' => 'Yuko', 'icon' => '🥋'],
            'shido' => ['label' => 'Shido (Punição)', 'icon' => '🟨'],
            'hansoku_make' => ['label' => 'Hansoku-make (Desclassificação)', 'icon' => '🟥'],
            'osaekomi_start' => ['label' => 'Osae-komi (Imobilização)', 'icon' => '⏱️'],
            'osaekomi_stop' => ['label' => 'Toketa (Fim da Imobilização)', 'icon' => '🛑'],
            'golden_score' => ['label' => 'Golden Score', 'icon' => '⏳'],
            // Karatê
            'karate_ippon' => ['label' => 'Ippon (3 pts)', 'icon' => '🥋'],
            'karate_wazaari' => ['label' => 'Waza-ari (2 pts)', 'icon' => '🥋'],
            'karate_yuko' => ['label' => 'Yuko (1 pt)', 'icon' => '🥋'],
            'senshu' => ['label' => 'Senshu (1º Ponto Sem Oposição)', 'icon' => '🥇'],
            'senshu_lost' => ['label' => 'Senshu Anulado (Torimasen)', 'icon' => '❌'],
            'chui' => ['label' => 'Chui (Advertência)', 'icon' => '⚠️'],
            'hansoku_chui' => ['label' => 'Hansoku Chui (Aviso de DQ)', 'icon' => '🟧'],
            'hansoku' => ['label' => 'Hansoku (Desclassificação da Luta)', 'icon' => '🟥'],
            'shikkaku' => ['label' => 'Shikkaku (Expulsão do Torneio)', 'icon' => '⛔'],
            'hantei' => ['label' => 'Hantei (Decisão dos Juízes)', 'icon' => '⚖️'],
            'kata_score' => ['label' => 'Nota de Kata', 'icon' => '📊'],
            // Boxe
            'knockdown' => ['label' => 'Knockdown (Contagem)', 'icon' => '🥊'],
            'point_deduction' => ['label' => 'Dedução de Ponto (-1)', 'icon' => '➖'],
            'warning' => ['label' => 'Advertência do Árbitro', 'icon' => '⚠️'],
            'round_score' => ['label' => 'Pontuação do Round', 'icon' => '📝'],
            'ko' => ['label' => 'Nocaute (KO)', 'icon' => '💥'],
            'tko' => ['label' => 'Nocaute Técnico (TKO)', 'icon' => '🛑'],
            // Muay Thai
            'muaythai_knockdown' => ['label' => 'Knockdown (Contagem até 10)', 'icon' => '🥊'],
            'muaythai_point_deduction' => ['label' => 'Dedução de Ponto (-1)', 'icon' => '➖'],
            'muaythai_warning' => ['label' => 'Advertência', 'icon' => '⚠️'],
            'muaythai_round_score' => ['label' => 'Papeleta do Round', 'icon' => '📝'],
            'muaythai_elbow_cut' => ['label' => 'Interrupção Médica por Corte', 'icon' => '🩸'],
            // Xadrez
            'chess_move' => ['label' => 'Lance Anotado', 'icon' => '♟️'],
            'illegal_move' => ['label' => 'Lance Ilegal', 'icon' => '⚠️'],
            'check' => ['label' => 'Xeque', 'icon' => '⚔️'],
            'checkmate' => ['label' => 'Xeque-mate', 'icon' => '👑'],
            'draw_offer' => ['label' => 'Proposta de Empate (Tablas)', 'icon' => '🤝'],
            'chess_result' => ['label' => 'Resultado da Partida', 'icon' => '🏁'],
        ];

        if ($match->events->count() > 0) {
            $tableEvents = $match->events
                ->sortByDesc('id') // O mais recente primeiro
                ->filter(fn($e) => !in_array($e->event_type, $auditTypes))
                ->map(function ($e) use ($eventLabels, $match, $rosterNumbers) {
                    $sportSlug = $match->championship->sport->slug ?? '';
                    $isVolley = str_contains($sportSlug, 'volei');
                    $info = $eventLabels[$e->event_type] ?? ['label' => ucfirst(str_replace('_', ' ', $e->event_type)), 'icon' => '📋'];

                    // Ajuste de ícone dinâmico baseado no esporte
                    $icon = $info['icon'] ?? '🏐';
                    $metadata = is_string($e->metadata) ? json_decode($e->metadata, true) : $e->metadata;
                    if ($isVolley && in_array($e->event_type, ['point', 'ace', 'ataque', 'saque', 'block', 'bloqueio'])) {
                        $icon = '🏐';
                        if (isset($metadata['volley_type'])) {
                            $vType = $metadata['volley_type'];
                            $labelMap = [
                                'ataque' => 'Ponto de Ataque',
                                'bloqueio' => 'Ponto de Bloqueio',
                                'saque' => 'Ponto de Saque (Ace)',
                                'erro' => 'Erro Adversário',
                            ];
                            $info['label'] = $metadata['label'] ?? $labelMap[$vType] ?? 'Ponto';
                        }
                    } else {
                        $info['label'] = $metadata['label'] ?? $info['label'];
                    }

                    $player = $e->player;
                    $number = null;
                    if ($player && $e->team_id) {
                        $number = $rosterNumbers[$e->team_id][$player->id][0]->number ?? null;
                    }

                    // Resolve Player Name
                    $pName = null;
                    if ($player) {
                        $pName = $player->nickname ?: $player->name;
                    } elseif (!empty($metadata['staff_name'])) {
                        $roleSuffix = !empty($metadata['staff_role']) ? " ({$metadata['staff_role']})" : " (Comissão)";
                        $pName = $metadata['staff_name'] . $roleSuffix;
                    } elseif (!empty($metadata['player_name'])) {
                        $pName = $metadata['player_name'];
                    } elseif (!empty($metadata['label']) && preg_match('/\((.*?)\)/', $metadata['label'], $matches)) {
                        $pName = $matches[1]; // Tenta extrair de "Ponto (Nome)"
                    } else {
                        // For team level events or missing records, use team name if possible
                        if ($e->team_id) {
                            $team = ($e->team_id == $match->home_team_id) ? $match->homeTeam : $match->awayTeam;
                            $pName = $team->name ?? 'Equipe';
                        } else {
                            $pName = 'Equipe';
                        }
                    }

                    return [
                        'id' => $e->id,
                        'type' => $e->event_type,
                        'label' => $info['label'],
                        'icon' => $icon,
                        'team_id' => $e->team_id,
                        'player_id' => $e->player_id,
                        'player_name' => $pName,
                        'player_number' => $number,
                        'minute' => $e->game_time ?? '00:00',
                        'period' => $e->period ?? ($isVolley ? '1º Set' : '1º Tempo'),
                        'value' => $e->value,
                        'metadata' => $metadata,
                    ];
                })->values();
            $details['events'] = $tableEvents;
        }
        if (!isset($details['sets']) || empty($details['sets'])) {
            $sportSlug = $match->championship->sport->slug ?? '';
            $isVolley = str_contains($sportSlug, 'volei') || in_array($sportSlug, ['futevolei', 'beach-tennis', 'tenis', 'tenis-mesa', 'tenis-de-mesa']);
            
            // For all sports, if we have setTimes or MatchSet rows, we can populate a 'sets' structure for the frontend
            if ($isVolley || $match->sets->count() > 0 || count($setTimes) > 0) {
                // Se existirem registros em MatchSet, usamos os MatchSet reais
                if ($match->sets->count() > 0) {
                    $details['sets'] = $match->sets
                        ->sortBy('set_number')
                        ->map(function ($s) use ($setTimes) {
                            $st = $setTimes[$s->set_number] ?? null;
                            return [
                                'id' => $s->id,
                                'set_number' => $s->set_number,
                                'home_score' => $s->home_score,
                                'away_score' => $s->away_score,
                                'status' => $s->status,
                                'start_time' => $s->start_time ?: ($st['start'] ?? null),
                                'end_time' => $s->end_time ?: ($st['end'] ?? null),
                            ];
                        })->toArray();
                } else {
                    // Para outros esportes ou vôlei sem match_sets, usamos os tempos descobertos nos eventos
                    $details['sets'] = [];
                    $maxSet = count($setTimes) > 0 ? max(array_keys($setTimes)) : ($isVolley ? 3 : 2);
                    for ($i = 1; $i <= $maxSet; $i++) {
                        $st = $setTimes[$i] ?? null;
                        $details['sets'][] = [
                            'set_number' => $i,
                            'home_score' => null, // Placar por período opcional aqui
                            'away_score' => null,
                            'start_time' => $st['start'] ?? null,
                            'end_time' => $st['end'] ?? null,
                        ];
                    }
                }
            } else {
                $details['sets'] = [];
            }
        } else {
            // Se já existirem sets no JSON (legacy), tentamos injetar os horários se faltarem
            foreach ($details['sets'] as &$s) {
                $num = $s['set_number'] ?? null;
                if ($num && empty($s['start_time'])) {
                    $s['start_time'] = $setTimes[$num]['start'] ?? null;
                }
                if ($num && empty($s['end_time'])) {
                    $s['end_time'] = $setTimes[$num]['end'] ?? null;
                }
            }
        }

        // 4. CALCULAR PARTICIPAÇÃO (Sets que cada jogador jogou)
        // Um jogador participou se:
        // - Estava em match_positions para aquele set
        // - Foi citado em evento de substitution naquele set (como player_in ou player_out)
        $participationMap = [];
        foreach ($positions as $pos) {
            $pId = $pos->player_id;
            $sNum = (int)$pos->set_number;
            if ($pId) {
                $participationMap[$pId][$sNum] = true;
            }
        }

        foreach ($match->events as $event) {
            if ($event->event_type === 'substitution') {
                $metadata = is_string($event->metadata) ? json_decode($event->metadata, true) : $event->metadata;
                $pIn = $metadata['player_in'] ?? $event->player_id;
                $pOut = $metadata['player_out'] ?? null;
                
                $setNum = 1;
                if (preg_match('/(\d+)/', $event->period, $m)) {
                    $setNum = (int)$m[1];
                }

                if ($pIn) $participationMap[$pIn][$setNum] = true;
                if ($pOut) $participationMap[$pOut][$setNum] = true;
            }
        }

        if (!isset($details['positions']))
            $details['positions'] = $positions;

        // Carregar comissão técnica dos times no campeonato
        $homeCt = DB::table('championship_team')
            ->where('championship_id', $champId)
            ->where('team_id', $match->home_team_id)
            ->first();
        $awayCt = DB::table('championship_team')
            ->where('championship_id', $champId)
            ->where('team_id', $match->away_team_id)
            ->first();

        $homeStaff = ($homeCt && $homeCt->staff) ? (json_decode($homeCt->staff, true) ?: []) : [];
        $awayStaff = ($awayCt && $awayCt->staff) ? (json_decode($awayCt->staff, true) ?: []) : [];

        if ($match->homeTeam) {
            $match->homeTeam->staff = $homeStaff;
        }
        if ($match->awayTeam) {
            $match->awayTeam->staff = $awayStaff;
        }

        // Carregar jogadores reais dos times (Rosters já carregados e filtrados no topo)
        $rosters = [
            'home' => $this->formatRoster($match->homeTeam, $participationMap),
            'away' => $this->formatRoster($match->awayTeam, $participationMap),
            'home_staff' => $homeStaff,
            'away_staff' => $awayStaff,
        ];

        // Calcular votação do MVP
        $mvpVotesSummary = [
            'public' => null,
            'mesario' => null,
            'arbitro' => null,
        ];

        foreach (['public', 'mesario', 'arbitro'] as $type) {
            $mostVoted = DB::table('mvp_votes')
                ->where('game_match_id', $match->id)
                ->where('voter_type', $type)
                ->select('voted_player_id', DB::raw('count(*) as votes_count'))
                ->groupBy('voted_player_id')
                ->orderByDesc('votes_count')
                ->first();

            if ($mostVoted) {
                $player = User::find($mostVoted->voted_player_id);
                if ($player) {
                    $mvpVotesSummary[$type] = [
                        'player_id' => $player->id,
                        'name' => $player->nickname ?: $player->name,
                        'votes_count' => $mostVoted->votes_count,
                        'photo_url' => $player->photo_url ?? ($player->photo ?? null),
                    ];
                }
            }
        }

        $sportSlug = $match->championship->sport->slug ?? 'football';
        $isCountdown = \App\Models\GameMatch::isMatchCountdown($match, $sportSlug);

        if (isset($details['sync_timer']) && is_array($details['sync_timer'])) {
            $details['sync_timer']['count_countDown'] = (bool) $isCountdown;
        } else {
            $details['sync_timer'] = [
                'count_countDown' => (bool) $isCountdown,
            ];
        }

        $details['count_countDown'] = (bool) $isCountdown;

        return response()->json([
            'match' => $match,
            'details' => $details,
            'rosters' => $rosters,
            'mvp_votes_summary' => $mvpVotesSummary,
            'server_time' => now()->timestamp * 1000,
            'sport' => $sportSlug,
            'count_countDown' => (bool) $isCountdown,
        ]);
    }

    // LISTA DE JOGADORES (ROSTER) REAL
    private function formatRoster($team, $participationMap = [])
    {
        if (!$team)
            return [];

        return $team->players->map(function ($player) use ($participationMap) {
            $pId = $player->id;
            $participatedSets = isset($participationMap[$pId]) ? array_keys($participationMap[$pId]) : [];
            
            return [
                'id' => $player->id,
                'number' => $player->pivot->number ?? '',
                'name' => $player->name,
                'nickname' => $player->nickname,
                'position' => $player->pivot->position,
                'participated_sets' => $participatedSets
            ];
        })->sort(function ($a, $b) {
            $numA = $a['number'] !== null && $a['number'] !== '' ? (int)$a['number'] : null;
            $numB = $b['number'] !== null && $b['number'] !== '' ? (int)$b['number'] : null;

            if ($numA !== null && $numB !== null) {
                if ($numA === $numB) {
                    return strnatcasecmp($a['name'], $b['name']);
                }
                return $numA <=> $numB;
            }

            if ($numA !== null) return -1;
            if ($numB !== null) return 1;

            return strnatcasecmp($a['name'], $b['name']);
        })->values();
    }

    // LANÇAR EVENTO (GOL, PONTO, CARTÃO)
    public function addEvent(Request $request, $id)
    {
        $match = GameMatch::findOrFail($id);
        $details = $match->match_details ?? [];
        if (!isset($details['events']))
            $details['events'] = [];

        $type = $request->input('type'); // goal, point, card, set_end
        $teamId = $request->input('team_id');
        $playerPoints = $request->input('points', 1); // 1, 2, 3 (basquete)

        // Adiciona evento
        $newEvent = [
            'id' => uniqid(),
            'type' => $type,
            'team_id' => $teamId,
            'player_name' => $request->input('player_name', 'Desconhecido'),
            'minute' => $request->input('minute', '00:00'),
            'period' => $request->input('period', '1º Tempo'),
            'created_at' => now()->toIso8601String()
        ];

        // Atualiza Placar Geral
        if ($type === 'goal' || $type === 'point' || strpos($type, 'pt') !== false) {
            if ($teamId == $match->home_team_id) {
                $match->home_score += $playerPoints;

                // Vôlei/Sets: Atualiza placar do set corrente também
                if (isset($details['current_set_score'])) {
                    $details['current_set_score']['home'] += $playerPoints;
                } else {
                    $details['current_set_score'] = ['home' => $playerPoints, 'away' => 0];
                }

            } else {
                $match->away_score += $playerPoints;

                if (isset($details['current_set_score'])) {
                    $details['current_set_score']['away'] += $playerPoints;
                } else {
                    $details['current_set_score'] = ['home' => 0, 'away' => $playerPoints];
                }
            }
        } else if ($type === 'irregularity') {
            $action = $request->input('metadata.irregularity_action');
            if ($action === 'wo') {
                if ($teamId == $match->home_team_id) {
                    $match->home_score = 0;
                    $match->away_score = 3;
                } else {
                    $match->home_score = 3;
                    $match->away_score = 0;
                }
            } else if ($action === 'remove_goals') {
                if ($teamId == $match->home_team_id) {
                    $match->home_score = 0;
                } else {
                    $match->away_score = 0;
                }
            }
        }

        // Push event
        array_unshift($details['events'], $newEvent); // O mais recente primeiro

        $match->match_details = $details;
        $match->status = 'live'; // Garante que está ao vivo
        $match->save();

        $champId = $match->championship_id;
        $match->load([
            'homeTeam.players' => function ($q) use ($champId) {
                $q->where('team_players.championship_id', $champId);
            },
            'awayTeam.players' => function ($q) use ($champId) {
                $q->where('team_players.championship_id', $champId);
            }
        ]);

        return response()->json([
            'success' => true,
            'match' => $match, // Retorna objeto atualizado com rosters filtrados
            'event' => $newEvent
        ]);
    }

    // CONTROLE DE SETS (Início/Fim)
    public function updateSet(Request $request, $id)
    {
        $match = GameMatch::findOrFail($id);
        $details = $match->match_details ?? [];

        // Formato enviado pelas súmulas de Vôlei de Praia / Futevôlei / Beach Tennis / Tênis de Mesa:
        // { set_number, home_score, away_score }
        if ($request->has('set_number')) {
            $setNumber = (int) $request->input('set_number');
            $homeScore = (int) $request->input('home_score', 0);
            $awayScore = (int) $request->input('away_score', 0);

            MatchSet::updateOrCreate(
                [
                    'game_match_id' => $match->id,
                    'set_number' => (string) $setNumber,
                ],
                [
                    'home_score' => $homeScore,
                    'away_score' => $awayScore,
                    'status' => 'finished',
                    'end_time' => now(),
                ]
            );

            $allSets = MatchSet::where('game_match_id', $match->id)
                ->orderBy('set_number')
                ->get();

            $details['sets'] = $allSets->map(fn($s) => [
                'id' => $s->id,
                'set_number' => (int) $s->set_number,
                'home_score' => (int) $s->home_score,
                'away_score' => (int) $s->away_score,
                'status' => $s->status,
            ])->values()->toArray();

            $homeSetsWon = $allSets->filter(fn($s) => $s->home_score > $s->away_score)->count();
            $awaySetsWon = $allSets->filter(fn($s) => $s->away_score > $s->home_score)->count();

            $match->home_score = $homeSetsWon;
            $match->away_score = $awaySetsWon;
            if ($match->status === 'scheduled') {
                $match->status = 'live';
            }
        }

        $action = $request->input('action'); // start_set, end_set

        if ($action === 'end_set') {
            // Salva o set atual no histórico
            $currentScore = $details['current_set_score'] ?? ['home' => 0, 'away' => 0];
            $details['sets'][] = [
                'label' => $request->input('label', count($details['sets'] ?? []) + 1 . 'º Set'),
                'home' => $currentScore['home'],
                'away' => $currentScore['away']
            ];
            // Reseta placar do set
            $details['current_set_score'] = ['home' => 0, 'away' => 0];

            $sportSlug = $match->championship->sport->slug ?? '';
            if (str_contains($sportSlug, 'volei')) {
                if ($currentScore['home'] > $currentScore['away']) {
                    $match->home_score++;
                } else {
                    $match->away_score++;
                }
            }
        }

        $match->match_details = $details;
        $match->save();

        $champId = $match->championship_id;
        $match->load([
            'homeTeam.players' => function ($q) use ($champId) {
                $q->where('team_players.championship_id', $champId);
            },
            'awayTeam.players' => function ($q) use ($champId) {
                $q->where('team_players.championship_id', $champId);
            }
        ]);

        return response()->json(['success' => true, 'match' => $match]);
    }

    // ATUALIZAR STATUS (Timer, Intervalo, Fim de Jogo)
    public function updateStatus(Request $request, $id)
    {
        $match = GameMatch::findOrFail($id);
        $status = $request->input('status'); // live, warmpup, finished, paused

        if ($status) {
            $match->status = $status;
            $match->save();
        }

        $champId = $match->championship_id;
        $match->load([
            'homeTeam.players' => function ($q) use ($champId) {
                $q->where('team_players.championship_id', $champId);
            },
            'awayTeam.players' => function ($q) use ($champId) {
                $q->where('team_players.championship_id', $champId);
            }
        ]);

        return response()->json(['success' => true, 'status' => $match->status, 'match' => $match]);
    }
}
