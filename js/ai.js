// AI 决策类 —— 基于 Minimax + Alpha-Beta 剪枝的全信息博弈
class AI {
    constructor(hand, lastPlayedCards, isNewRound, currentPlayer, lastPlayer, landlord, allHands, passCount) {
        this.hand = hand;
        this.lastPlayedCards = lastPlayedCards;
        this.isNewRound = isNewRound || !lastPlayedCards;
        this.currentPlayer = currentPlayer;
        this.lastPlayer = lastPlayer;
        this.landlord = landlord;
        this.allHands = allHands || [[], [], []];
        this.passCount = passCount || 0;
    }

    // ---- 主入口 ----

    decide() {
        const state = {
            hands: this.allHands.map(h => h.map(c => c.value).sort((a, b) => a - b)),
            currentPlayer: this.currentPlayer,
            lastPlay: this.lastPlayedCards
                ? this.lastPlayedCards.map(c => c.value).sort((a, b) => a - b)
                : null,
            lastPlayer: this.lastPlayer,
            passCount: this.passCount,
            landlord: this.landlord,
        };

        const moves = this.generateMoves(state);
        if (moves.length === 0) return { type: 'pass' };
        if (moves.length === 1) return this.moveToCardPlay(moves[0], this.hand);

        let bestMove = moves[0];
        let bestScore = -Infinity;
        let alpha = -Infinity;

        for (const move of moves) {
            const score = this.minimax(this.applyMove(state, move), 4, alpha, Infinity);
            const maxVal = move.type === 'play' ? Math.max(...move.values) : 0;
            const cardCount = move.type === 'play' ? move.values.length : 0;

            // 跟牌时用远大于对方的牌 → overkill 惩罚（同牌数跟牌才计，排除炸弹/王炸特殊压制）
            let overkill = 0;
            if (move.type === 'play' && state.lastPlay &&
                move.values.length === state.lastPlay.length && maxVal >= 11) {
                const lastMax = Math.max(...state.lastPlay);
                if (maxVal > lastMax) overkill = (maxVal - lastMax) * 0.45;
            }

            const adjusted = score - maxVal * 0.15 + cardCount * 0.25 - overkill;
            if (adjusted > bestScore) {
                bestScore = adjusted;
                bestMove = move;
            }
            alpha = Math.max(alpha, score);
        }

        return this.moveToCardPlay(bestMove, this.hand);
    }

    // ---- Minimax + Alpha-Beta ----

    minimax(state, depth, alpha, beta) {
        const winner = this.getWinner(state);
        if (winner !== -1) return this.scoreForWinner(winner, state);
        if (depth === 0) return this.evaluate(state);

        const moves = this.generateMoves(state);
        if (moves.length === 0) return this.evaluate(state);

        if (this.isAlly(state.currentPlayer, state)) {
            let best = -Infinity;
            for (const move of moves) {
                best = Math.max(best, this.minimax(this.applyMove(state, move), depth - 1, alpha, beta));
                alpha = Math.max(alpha, best);
                if (beta <= alpha) break;
            }
            return best;
        } else {
            let best = Infinity;
            for (const move of moves) {
                best = Math.min(best, this.minimax(this.applyMove(state, move), depth - 1, alpha, beta));
                beta = Math.min(beta, best);
                if (beta <= alpha) break;
            }
            return best;
        }
    }

    // 是否与 AI 同阵营
    isAlly(playerIdx, state) {
        const aiIsLandlord = this.currentPlayer === state.landlord;
        return aiIsLandlord
            ? playerIdx === this.currentPlayer
            : playerIdx !== state.landlord;
    }

    getWinner(state) {
        for (let i = 0; i < 3; i++) if (state.hands[i].length === 0) return i;
        return -1;
    }

    scoreForWinner(winner, state) {
        const aiIsLandlord = this.currentPlayer === state.landlord;
        const winIsLandlord = winner === state.landlord;
        return aiIsLandlord === winIsLandlord ? 10000 : -10000;
    }

    // 持有王炸/炸弹的战略保留价值（减少 AI 的"有效轮数"，鼓励保留）
    calcTrumpBonus(values) {
        const c = {};
        values.forEach(v => { c[v] = (c[v] || 0) + 1; });
        let bonus = 0;
        if (c[16] >= 1 && c[17] >= 1) {
            bonus += 4.0; // 王炸整体价值高于两张单独持有
        } else {
            if (c[16] >= 1) bonus += 2.5; // 单小王：bonus(2.5) > weight(0.7)，出小王让eff净升+1.8，评分-18
            if (c[17] >= 1) bonus += 2.5; // 单大王：同理
        }
        for (const v of Object.keys(c).map(Number)) {
            if (c[v] >= 4) bonus += 2.0;  // 炸弹
            if (v === 15) bonus += c[v] * 1.2; // 2：weight=0.7，bonus>0.7 → 出2会让eff升，不划算
            if (v === 14) bonus += c[v] * 0.8; // A：稍有保留价值
        }
        return bonus;
    }

    // 局面评分：正 = AI 有利，负 = 对手有利
    evaluate(state) {
        const ai = this.currentPlayer;
        const aiIsLandlord = ai === state.landlord;
        const eff = i => this.estimateMinRounds(state.hands[i]) - this.calcTrumpBonus(state.hands[i]);
        const aiEff = eff(ai);

        if (aiIsLandlord) {
            const farmers = [0, 1, 2].filter(i => i !== state.landlord);
            const farmerMin = Math.min(...farmers.map(i => eff(i)));
            return (farmerMin - aiEff) * 10;
        } else {
            const landlordEff = eff(state.landlord);
            const teammateIdx = [0, 1, 2].find(i => i !== ai && i !== state.landlord);
            const teammateEff = teammateIdx !== undefined ? eff(teammateIdx) : Infinity;
            return (landlordEff - Math.min(aiEff, teammateEff)) * 10;
        }
    }

    // 估算最少需要几轮出完手牌（单张按大小加权以鼓励先出小牌）
    estimateMinRounds(values) {
        if (values.length === 0) return 0;
        const c = {};
        values.forEach(v => { c[v] = (c[v] || 0) + 1; });

        let rounds = 0;

        // 王炸：1 轮（战略价值通过 calcTrumpBonus 体现）
        if (c[16] >= 1 && c[17] >= 1) { rounds += 1; c[16]--; c[17]--; }

        // 炸弹：1 轮
        for (const v of Object.keys(c).map(Number)) {
            while (c[v] >= 4) { rounds += 1; c[v] -= 4; }
        }

        // 顺子（贪心：找最长连续段）
        const sv = [...new Set(values.filter(v => v >= 3 && v <= 14 && c[v] > 0))].sort((a, b) => a - b);
        let i = 0;
        while (i < sv.length) {
            let len = 1;
            while (i + len < sv.length && sv[i + len] === sv[i] + len && c[sv[i + len]] > 0) len++;
            if (len >= 5) {
                rounds++;
                for (let j = i; j < i + len; j++) c[sv[j]]--;
            }
            i++;
        }

        // 三张
        for (const v of Object.keys(c).map(Number)) {
            while (c[v] >= 3) { rounds++; c[v] -= 3; }
        }
        // 对子
        for (const v of Object.keys(c).map(Number)) {
            while (c[v] >= 2) { rounds++; c[v] -= 2; }
        }
        // 单张（小牌权重高 = 更亟需出掉，大牌权重低 = 留着代价小）
        for (const v of Object.keys(c).map(Number)) {
            const w = v <= 6 ? 1.6 : (v <= 10 ? 1.3 : (v <= 13 ? 1.0 : 0.7));
            rounds += c[v] * w;
        }

        return rounds;
    }

    // ---- 状态转换 ----

    applyMove(state, move) {
        const newHands = state.hands.map(h => [...h]);
        let { lastPlay, lastPlayer, passCount } = state;

        if (move.type === 'play') {
            const toRemove = [...move.values];
            newHands[state.currentPlayer] = newHands[state.currentPlayer].filter(v => {
                const idx = toRemove.indexOf(v);
                if (idx !== -1) { toRemove.splice(idx, 1); return false; }
                return true;
            });
            lastPlay = [...move.values].sort((a, b) => a - b);
            lastPlayer = state.currentPlayer;
            passCount = 0;
        } else {
            passCount++;
            if (passCount >= 2) { lastPlay = null; lastPlayer = -1; passCount = 0; }
        }

        const next = { 0: 2, 1: 0, 2: 1 };
        return { hands: newHands, currentPlayer: next[state.currentPlayer], lastPlay, lastPlayer, passCount, landlord: state.landlord };
    }

    // ---- 出牌生成 ----

    generateMoves(state) {
        const hand = state.hands[state.currentPlayer];
        if (hand.length === 0) return [];

        const isNewRound = !state.lastPlay || state.lastPlayer === state.currentPlayer || state.lastPlayer === -1;
        if (isNewRound) return this.genNewRound(hand);

        // 上家是队友（农民互相），不抢队友的胜利轮次，直接不出
        if (state.lastPlayer !== -1 && this.isAlly(state.lastPlayer, state) && state.lastPlayer !== state.currentPlayer) {
            return [{ type: 'pass' }];
        }

        const last = this.analyzeValues(state.lastPlay);
        if (!last) return [{ type: 'pass' }];
        return [{ type: 'pass' }, ...this.genFollow(hand, last)];
    }

    genNewRound(hand) {
        const moves = [];
        const c = {};
        hand.forEach(v => { c[v] = (c[v] || 0) + 1; });
        const vals = Object.keys(c).map(Number).sort((a, b) => a - b);

        // 单张
        vals.forEach(v => moves.push({ type: 'play', values: [v] }));
        // 对子
        vals.filter(v => c[v] >= 2 && v < 16).forEach(v => moves.push({ type: 'play', values: [v, v] }));
        // 三张
        vals.filter(v => c[v] >= 3).forEach(v => moves.push({ type: 'play', values: [v, v, v] }));
        // 炸弹
        vals.filter(v => c[v] === 4).forEach(v => moves.push({ type: 'play', values: [v, v, v, v] }));
        // 王炸
        if (c[16] >= 1 && c[17] >= 1) moves.push({ type: 'play', values: [16, 17] });

        // 三带一：生成"最小牌"和"最小非2/王"两种 kicker，避免浪费大牌
        vals.filter(v => c[v] >= 3).forEach(v => {
            const avail = vals.filter(u => u !== v);
            if (avail.length === 0) return;
            const kickers = new Set([avail[0]]);
            const small = avail.find(u => u <= 13);
            if (small !== undefined) kickers.add(small);
            kickers.forEach(k => moves.push({ type: 'play', values: [v, v, v, k] }));
        });
        // 三带对：同样优先非2/王的对子
        vals.filter(v => c[v] >= 3).forEach(v => {
            const pairs = vals.filter(u => u !== v && c[u] >= 2);
            if (pairs.length === 0) return;
            const kickers = new Set([pairs[0]]);
            const smallPair = pairs.find(u => u <= 13);
            if (smallPair !== undefined) kickers.add(smallPair);
            kickers.forEach(pv => moves.push({ type: 'play', values: [v, v, v, pv, pv] }));
        });
        // 四带二
        vals.filter(v => c[v] === 4).forEach(v => {
            const avail = vals.filter(u => u !== v);
            if (avail.length >= 2) moves.push({ type: 'play', values: [v, v, v, v, avail[0], avail[1]] });
        });

        // 顺子（枚举所有长度）
        for (let len = 5; len <= 12; len++) {
            const s = this.findStraight(hand, len);
            if (!s) break;
            moves.push({ type: 'play', values: s });
        }
        // 连对
        for (let len = 6; len <= 20; len += 2) {
            const ps = this.findPairStraight(hand, len);
            if (!ps) break;
            moves.push({ type: 'play', values: ps });
        }
        // 飞机（不带）
        for (let len = 6; len <= 18; len += 3) {
            const p = this.findPlane(hand, len);
            if (!p) break;
            moves.push({ type: 'play', values: p });
        }
        // 飞机带单
        for (let len = 6; len <= 18; len += 3) {
            const planes = this.findAllPlanes(hand, len);
            if (planes.length === 0) break;
            planes.forEach(p => {
                const used = new Set(p);
                const n = len / 3;
                const avail = vals.filter(v => !used.has(v));
                if (avail.length >= n)
                    moves.push({ type: 'play', values: [...p, ...avail.slice(0, n)] });
            });
        }
        // 飞机带对
        for (let len = 6; len <= 18; len += 3) {
            const planes = this.findAllPlanes(hand, len);
            if (planes.length === 0) break;
            planes.forEach(p => {
                const used = new Set(p);
                const n = len / 3;
                const pairVals = vals.filter(v => !used.has(v) && c[v] >= 2);
                if (pairVals.length >= n)
                    moves.push({ type: 'play', values: [...p, ...pairVals.slice(0, n).flatMap(v => [v, v])] });
            });
        }

        return moves;
    }

    genFollow(hand, last) {
        const moves = [];
        const c = {};
        hand.forEach(v => { c[v] = (c[v] || 0) + 1; });
        const vals = Object.keys(c).map(Number).sort((a, b) => a - b);

        // 王炸压一切（非王炸）
        if (last.type !== 'rocket' && c[16] >= 1 && c[17] >= 1)
            moves.push({ type: 'play', values: [16, 17] });

        // 炸弹压非炸弹/王炸
        if (last.type !== 'rocket') {
            vals.filter(v => c[v] === 4).forEach(v => {
                if (last.type !== 'bomb' || v > last.value)
                    moves.push({ type: 'play', values: [v, v, v, v] });
            });
        }

        switch (last.type) {
            case 'single':
                vals.filter(v => v > last.value).forEach(v => moves.push({ type: 'play', values: [v] }));
                break;
            case 'pair':
                vals.filter(v => v > last.value && c[v] >= 2 && v < 16)
                    .forEach(v => moves.push({ type: 'play', values: [v, v] }));
                break;
            case 'triple':
                vals.filter(v => v > last.value && c[v] >= 3)
                    .forEach(v => moves.push({ type: 'play', values: [v, v, v] }));
                break;
            case 'triple_with_one':
                vals.filter(v => v > last.value && c[v] >= 3).forEach(v => {
                    const avail = vals.filter(u => u !== v);
                    if (avail.length === 0) return;
                    const kickers = new Set([avail[0]]);
                    const small = avail.find(u => u <= 13);
                    if (small !== undefined) kickers.add(small);
                    kickers.forEach(k => moves.push({ type: 'play', values: [v, v, v, k] }));
                });
                break;
            case 'triple_with_pair':
                vals.filter(v => v > last.value && c[v] >= 3).forEach(v => {
                    const pairs = vals.filter(u => u !== v && c[u] >= 2);
                    if (pairs.length === 0) return;
                    const kickers = new Set([pairs[0]]);
                    const smallPair = pairs.find(u => u <= 13);
                    if (smallPair !== undefined) kickers.add(smallPair);
                    kickers.forEach(pv => moves.push({ type: 'play', values: [v, v, v, pv, pv] }));
                });
                break;
            case 'straight':
                this.findAllStraights(hand, last.length)
                    .filter(s => s[s.length - 1] > last.value)
                    .forEach(s => moves.push({ type: 'play', values: s }));
                break;
            case 'pair_straight':
                this.findAllPairStraights(hand, last.length)
                    .filter(ps => ps[ps.length - 1] > last.value)
                    .forEach(ps => moves.push({ type: 'play', values: ps }));
                break;
            case 'plane':
                this.findAllPlanes(hand, last.length)
                    .filter(p => p[p.length - 1] > last.value)
                    .forEach(p => moves.push({ type: 'play', values: p }));
                break;
            case 'plane_with_single': {
                const pLen = Math.floor(last.length / 4) * 3;
                this.findAllPlanes(hand, pLen)
                    .filter(p => p[p.length - 1] > last.value)
                    .forEach(p => {
                        const used = new Set(p);
                        const avail = vals.filter(v => !used.has(v));
                        const n = pLen / 3;
                        if (avail.length >= n) moves.push({ type: 'play', values: [...p, ...avail.slice(0, n)] });
                    });
                break;
            }
            case 'plane_with_pair': {
                const pLen = Math.floor(last.length / 5) * 3;
                this.findAllPlanes(hand, pLen)
                    .filter(p => p[p.length - 1] > last.value)
                    .forEach(p => {
                        const used = new Set(p);
                        const pairVals = vals.filter(v => !used.has(v) && c[v] >= 2);
                        const n = pLen / 3;
                        if (pairVals.length >= n)
                            moves.push({ type: 'play', values: [...p, ...pairVals.slice(0, n).flatMap(v => [v, v])] });
                    });
                break;
            }
            case 'four_with_two':
                vals.filter(v => c[v] === 4 && v > last.value).forEach(v => {
                    const avail = vals.filter(u => u !== v);
                    if (avail.length >= 2) moves.push({ type: 'play', values: [v, v, v, v, avail[0], avail[1]] });
                });
                break;
        }

        return moves;
    }

    // ---- 分析值数组的牌型 ----

    analyzeValues(vals) {
        if (!vals || vals.length === 0) return null;
        const s = [...vals].sort((a, b) => a - b);
        const c = {};
        s.forEach(v => { c[v] = (c[v] || 0) + 1; });
        const cv = Object.values(c).sort((a, b) => b - a);
        const uv = Object.keys(c).map(Number).sort((a, b) => a - b);
        const cons = arr => arr.every((v, i) => i === 0 || v === arr[i - 1] + 1);

        if (s.length === 2 && s[0] === 16 && s[1] === 17) return { type: 'rocket', value: 17, length: 2 };
        if (s.length === 4 && cv[0] === 4) return { type: 'bomb', value: uv[0], length: 4 };
        if (s.length === 1) return { type: 'single', value: s[0], length: 1 };
        if (s.length === 2 && cv[0] === 2) return { type: 'pair', value: uv[0], length: 2 };
        if (s.length === 3 && cv[0] === 3) return { type: 'triple', value: uv[0], length: 3 };
        if (s.length === 4 && cv[0] === 3) return { type: 'triple_with_one', value: uv.find(v => c[v] === 3), length: 4 };
        if (s.length === 5 && cv[0] === 3 && cv[1] === 2) return { type: 'triple_with_pair', value: uv.find(v => c[v] === 3), length: 5 };
        if (s.length === 6 && cv[0] === 4) return { type: 'four_with_two', value: uv.find(v => c[v] === 4), length: 6 };

        const noJoker = !s.includes(15) && !s.includes(16) && !s.includes(17);
        if (s.length >= 5 && cv.every(v => v === 1) && noJoker && cons(uv))
            return { type: 'straight', value: uv[uv.length - 1], length: s.length };
        if (s.length >= 6 && s.length % 2 === 0 && cv.every(v => v === 2) && noJoker && cons(uv))
            return { type: 'pair_straight', value: uv[uv.length - 1], length: s.length };
        if (s.length >= 6 && s.length % 3 === 0 && cv.every(v => v === 3) && noJoker && cons(uv))
            return { type: 'plane', value: uv[uv.length - 1], length: s.length };

        const tc = cv.filter(v => v === 3).length;
        const tvs = uv.filter(v => c[v] === 3);
        if (tc >= 2 && noJoker && cons(tvs)) {
            if (cv.filter(v => v === 1).length === tc)
                return { type: 'plane_with_single', value: tvs[tvs.length - 1], length: s.length };
            if (cv.filter(v => v === 2).length === tc)
                return { type: 'plane_with_pair', value: tvs[tvs.length - 1], length: s.length };
        }
        return null;
    }

    // ---- 值数组移到 Card 出牌 ----

    moveToCardPlay(move, hand) {
        if (move.type === 'pass') return { type: 'pass' };
        const used = new Set();
        const cards = move.values.map(v => {
            const card = hand.find(x => x.value === v && !used.has(x.id));
            if (card) used.add(card.id);
            return card;
        }).filter(Boolean);
        return cards.length === move.values.length ? { type: 'play', cards } : { type: 'pass' };
    }

    // ---- 牌型查找辅助（基于值数组）----

    findStraight(hand, len = 5) {
        const uv = [...new Set(hand.filter(v => v <= 14))].sort((a, b) => a - b);
        for (let i = 0; i <= uv.length - len; i++) {
            let ok = true;
            for (let j = 1; j < len; j++) if (uv[i + j] !== uv[i] + j) { ok = false; break; }
            if (ok) return uv.slice(i, i + len);
        }
        return null;
    }

    findAllStraights(hand, len) {
        const uv = [...new Set(hand.filter(v => v <= 14))].sort((a, b) => a - b);
        const res = [];
        for (let i = 0; i <= uv.length - len; i++) {
            let ok = true;
            for (let j = 1; j < len; j++) if (uv[i + j] !== uv[i] + j) { ok = false; break; }
            if (ok) res.push(uv.slice(i, i + len));
        }
        return res;
    }

    findPairStraight(hand, len = 6) {
        const pc = len / 2;
        const c = {};
        hand.forEach(v => { c[v] = (c[v] || 0) + 1; });
        const pv = Object.keys(c).filter(v => c[v] >= 2 && Number(v) <= 14).map(Number).sort((a, b) => a - b);
        if (pv.length < pc) return null;
        for (let i = 0; i <= pv.length - pc; i++) {
            let ok = true;
            for (let j = 1; j < pc; j++) if (pv[i + j] !== pv[i] + j) { ok = false; break; }
            if (ok) return pv.slice(i, i + pc).flatMap(v => [v, v]);
        }
        return null;
    }

    findAllPairStraights(hand, len) {
        const pc = len / 2;
        const c = {};
        hand.forEach(v => { c[v] = (c[v] || 0) + 1; });
        const pv = Object.keys(c).filter(v => c[v] >= 2 && Number(v) <= 14).map(Number).sort((a, b) => a - b);
        const res = [];
        if (pv.length < pc) return res;
        for (let i = 0; i <= pv.length - pc; i++) {
            let ok = true;
            for (let j = 1; j < pc; j++) if (pv[i + j] !== pv[i] + j) { ok = false; break; }
            if (ok) res.push(pv.slice(i, i + pc).flatMap(v => [v, v]));
        }
        return res;
    }

    findPlane(hand, len = 6) {
        const tc = len / 3;
        const c = {};
        hand.forEach(v => { c[v] = (c[v] || 0) + 1; });
        const tv = Object.keys(c).filter(v => c[v] >= 3 && Number(v) <= 14).map(Number).sort((a, b) => a - b);
        if (tv.length < tc) return null;
        for (let i = 0; i <= tv.length - tc; i++) {
            let ok = true;
            for (let j = 1; j < tc; j++) if (tv[i + j] !== tv[i] + j) { ok = false; break; }
            if (ok) return tv.slice(i, i + tc).flatMap(v => [v, v, v]);
        }
        return null;
    }

    findAllPlanes(hand, len) {
        const tc = len / 3;
        const c = {};
        hand.forEach(v => { c[v] = (c[v] || 0) + 1; });
        const tv = Object.keys(c).filter(v => c[v] >= 3 && Number(v) <= 14).map(Number).sort((a, b) => a - b);
        const res = [];
        if (tv.length < tc) return res;
        for (let i = 0; i <= tv.length - tc; i++) {
            let ok = true;
            for (let j = 1; j < tc; j++) if (tv[i + j] !== tv[i] + j) { ok = false; break; }
            if (ok) res.push(tv.slice(i, i + tc).flatMap(v => [v, v, v]));
        }
        return res;
    }
}
