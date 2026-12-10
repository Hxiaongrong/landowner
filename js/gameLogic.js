// 游戏逻辑类
class Game {
    constructor() {
        this.deck = new Deck();
        this.players = [[], [], []]; // 0: 玩家, 1-2: 电脑
        this.bottomCards = [];
        this.bottomCardsPlayed = false; // 底牌是否已打出
        this.landlord = -1;
        this.currentPlayer = 0;
        this.lastPlayedCards = null;
        this.lastPlayer = -1;
        this.passCount = 0;
        this.gameState = 'ready'; // ready, calling, playing, ended
        this.selectedCards = [];
        // 叫地主相关
        this.callingPlayer = -1; // 当前叫地主的玩家
        this.callCount = 0; // 已叫地主的人数
        this.multiplier = 1; // 倍数
        this.hasCalled = [false, false, false]; // 各玩家是否已叫过
        // 积分系统
        this.score = 0;
        this.totalScore = this.loadTotalScore();
    }

    // 从localStorage加载累计积分
    loadTotalScore() {
        const saved = localStorage.getItem('doudizhuTotalScore');
        return saved ? parseInt(saved) : 0;
    }

    // 保存累计积分到localStorage
    saveTotalScore() {
        localStorage.setItem('doudizhuTotalScore', this.totalScore.toString());
    }

    // 开始游戏
    start(firstCaller = null) {
        console.log('[Game] start called, firstCaller:', firstCaller);
        this.deck.shuffle();
        const { hands, bottomCards } = this.deck.deal(3);
        this.players = hands;
        this.bottomCards = bottomCards;
        this.bottomCardsPlayed = false;
        this.landlord = -1;
        // 随机选择第一个叫地主的玩家，或者使用指定的玩家
        this.currentPlayer = firstCaller !== null ? firstCaller : Math.floor(Math.random() * 3);
        console.log('[Game] currentPlayer set to:', this.currentPlayer);
        this.lastPlayedCards = null;
        this.lastPlayer = -1;
        this.passCount = 0;
        this.gameState = 'calling';
        this.selectedCards = [];
        this.callCount = 0;
        this.callingPlayer = -1;
        this.multiplier = 1;
        this.hasCalled = [false, false, false];
        this.hasPassed = [false, false, false]; // 各玩家是否已放弃叫地主

        // 对所有玩家的手牌进行排序（从大到小）
        this.players.forEach(hand => {
            hand.forEach(card => card.selected = false); // 清除选中状态
            hand.sort((a, b) => b.value - a.value);
        });

        // 清除徽章
        this.clearAllBadges();

        // 设置事件委托
        this.setupCardClickHandler();

        this.updateUI(true);
        this.showCallingPhase();

        // 如果第一个是电脑，自动叫地主
        if (this.currentPlayer !== 0) {
            setTimeout(() => this.aiCall(), 1000);
        }
    }

    // 设置卡牌点击事件委托
    setupCardClickHandler() {
        const cardsContainer = document.getElementById('cards0');
        cardsContainer.addEventListener('click', (e) => {
            const cardEl = e.target.closest('.card');
            if (cardEl && cardEl.dataset.cardId !== undefined) {
                const cardId = parseInt(cardEl.dataset.cardId);
                const card = this.players[0].find(c => c.id === cardId);
                if (card) {
                    this.toggleCardSelection(card);
                }
            }
        });
    }

    // 显示叫地主阶段
    showCallingPhase() {
        const playerName = this.currentPlayer === 0 ? '你' : `电脑${this.currentPlayer}`;
        this.updateStatus(`${playerName}正在叫地主...`);
        this.updateButtons('calling');
    }

    // 叫地主
    callLandlord() {
        if (this.currentPlayer !== 0) return;
        // 只有在没人叫地主时才能叫地主
        if (this.callingPlayer !== -1) return;

        this.hasCalled[0] = true;
        this.callCount++;
        this.callingPlayer = 0;
        this.multiplier = 1;
        this.setPlayerBadge(0, '叫地主', 'call');
        this.showPlayerAction(0, '叫地主');
        const playerName = this.currentPlayer === 0 ? '你' : `电脑${this.currentPlayer}`;
        this.updateStatus(`${playerName}叫地主，当前倍数：${this.multiplier}`);
        this.nextCallingPlayer();
    }

    // 不叫地主
    notCallLandlord() {
        if (this.currentPlayer !== 0) return;

        this.hasCalled[0] = true;
        this.hasPassed[0] = true; // 标记为放弃叫地主
        this.callCount++;
        this.setPlayerBadge(0, '不叫', 'pass');
        this.showPlayerAction(0, '不叫');

        const playerName = this.currentPlayer === 0 ? '你' : `电脑${this.currentPlayer}`;
        if (this.callingPlayer === -1) {
            // 还没人叫，继续
            this.updateStatus(`${playerName}不叫`);
        } else {
            // 已经有人叫了，不叫就是放弃加倍
            this.updateStatus(`${playerName}不叫`);
        }
        this.nextCallingPlayer();
    }

    // 加倍
    doubleLandlord() {
        if (this.currentPlayer !== 0) return;
        // 只有已经有人叫地主且自己没有放弃过才能加倍
        if (this.callingPlayer === -1 || this.hasPassed[0]) return;

        this.hasCalled[0] = true;
        this.callCount++;
        this.multiplier *= 2;
        this.setPlayerBadge(0, `×${this.multiplier}`, 'double');
        this.showPlayerAction(0, '加倍');
        const playerName = this.currentPlayer === 0 ? '你' : `电脑${this.currentPlayer}`;
        this.updateStatus(`${playerName}加倍，当前倍数：${this.multiplier}`);
        this.nextCallingPlayer();
    }

    // 下一个叫地主的玩家
    nextCallingPlayer() {
        // 不清除当前玩家的操作提示，保留叫地主/加倍的提示

        // 检查是否所有玩家都已叫过
        if (this.callCount >= 3) {
            // 确定地主
            if (this.callingPlayer === -1) {
                // 没人叫，重新发牌，从电脑1开始叫地主
                this.updateStatus('没人叫地主，重新发牌');
                setTimeout(() => {
                    this.start(1); // 从电脑1开始叫地主
                }, 2000);
                return;
            }
            this.setLandlord(this.callingPlayer);
            return;
        }

        // 逆时针顺序：0→2→1→0
        const nextPlayerMap = { 0: 2, 1: 0, 2: 1 };
        this.currentPlayer = nextPlayerMap[this.currentPlayer];

        this.updateUI();
        this.showCallingPhase();

        // 如果是电脑，自动叫地主
        if (this.currentPlayer !== 0) {
            setTimeout(() => this.aiCall(), 1200);
        }
    }

    // AI叫地主
    aiCall() {
        const playerIndex = this.currentPlayer;
        this.hasCalled[playerIndex] = true;
        this.callCount++;

        // 简单AI：根据手牌质量决定是否叫地主
        const hand = this.players[playerIndex];
        const score = this.evaluateHand(hand);

        // 降低叫地主阈值，让电脑更容易叫地主
        const callThreshold = this.callingPlayer === -1 ? 35 : 40;

        if (this.callingPlayer === -1) {
            // 还没人叫地主，可以叫地主
            if (score >= callThreshold) {
                this.callingPlayer = playerIndex;
                this.multiplier = 1;
                this.setPlayerBadge(playerIndex, '叫地主', 'call');
                this.showPlayerAction(playerIndex, '叫地主');
                this.updateStatus(`电脑${playerIndex}叫地主，当前倍数：${this.multiplier}`);
            } else {
                this.hasPassed[playerIndex] = true; // 标记为放弃叫地主
                this.setPlayerBadge(playerIndex, '不叫', 'pass');
                this.showPlayerAction(playerIndex, '不叫');
                this.updateStatus(`电脑${playerIndex}不叫`);
            }
        } else {
            // 已经有人叫地主了，只能加倍或不叫
            // 如果之前没放弃过，可以选择加倍
            if (!this.hasPassed[playerIndex] && score >= callThreshold && Math.random() > 0.3) {
                this.multiplier *= 2;
                this.setPlayerBadge(playerIndex, `×${this.multiplier}`, 'double');
                this.showPlayerAction(playerIndex, '加倍');
                this.updateStatus(`电脑${playerIndex}加倍，当前倍数：${this.multiplier}`);
            } else {
                this.setPlayerBadge(playerIndex, '不叫', 'pass');
                this.showPlayerAction(playerIndex, '不叫');
                this.updateStatus(`电脑${playerIndex}不叫`);
            }
        }

        this.nextCallingPlayer();
    }

    // 评估手牌质量
    evaluateHand(hand) {
        let score = 0;
        const counts = {};

        hand.forEach(card => {
            counts[card.value] = (counts[card.value] || 0) + 1;
        });

        // 炸弹加分（大幅提高）
        Object.values(counts).forEach(count => {
            if (count === 4) score += 25;
        });

        // 大小王加分
        if (hand.some(c => c.value === 17)) score += 18;
        if (hand.some(c => c.value === 16)) score += 12;

        // 2和A加分
        hand.forEach(card => {
            if (card.value === 15) score += 6; // 2
            if (card.value === 14) score += 4; // A
        });

        // 对子加分
        Object.values(counts).forEach(count => {
            if (count === 2) score += 3;
        });

        // 三张加分
        Object.values(counts).forEach(count => {
            if (count === 3) score += 5;
        });

        return score;
    }

    // 设置地主
    setLandlord(playerIndex) {
        console.log('[Game] setLandlord called with playerIndex:', playerIndex);
        this.landlord = playerIndex;
        this.bottomCardsPlayed = false; // 重置底牌已打出状态
        this.players[playerIndex].push(...this.bottomCards);
        // 从大到小排序
        this.players[playerIndex].forEach(card => card.selected = false);
        this.players[playerIndex].sort((a, b) => b.value - a.value);

        this.currentPlayer = playerIndex;
        this.gameState = 'playing';
        console.log('[Game] gameState set to playing, currentPlayer:', this.currentPlayer);

        // 只清除非地主玩家的操作提示，保留地主的叫地主/加倍提示
        for (let i = 0; i < 3; i++) {
            if (i !== playerIndex) {
                this.clearPlayerAction(i);
            }
        }

        // 强制刷新所有玩家的手牌显示，确保排序正确
        this.updateUI(true);
        // 保留地主之前的操作提示（叫地主或加倍），然后显示成为地主
        this.showPlayerAction(playerIndex, '成为地主！');
        this.updateButtons('playing');

        if (playerIndex !== 0) {
            console.log('[Game] AI landlord, will play in 1.5s');
            setTimeout(() => this.aiPlay(), 1500);
        }
    }

    // 出牌
    playCards() {
        if (this.currentPlayer !== 0) return;

        const cards = this.selectedCards;
        if (cards.length === 0) {
            this.showMessage('请选择要出的牌');
            return;
        }

        const analysis = CardAnalyzer.analyze(cards);
        if (!analysis) {
            this.showMessage('无效的牌型');
            return;
        }

        // 检查是否能管上
        if (this.lastPlayedCards && this.lastPlayer !== 0) {
            if (!CardAnalyzer.canBeat(cards, this.lastPlayedCards)) {
                this.showMessage('出的牌必须大于上家');
                return;
            }
        }

        this.executePlay(0, cards);
    }

    // 执行出牌
    executePlay(playerIndex, cards) {
        // 从玩家手牌中移除（使用ID比较）
        const cardIds = cards.map(c => c.id);
        this.players[playerIndex] = this.players[playerIndex].filter(c => !cardIds.includes(c.id));

        this.lastPlayedCards = cards;
        this.lastPlayer = playerIndex;
        this.passCount = 0;

        // 如果是地主第一次出牌，标记底牌已打出
        if (!this.bottomCardsPlayed && playerIndex === this.landlord) {
            this.bottomCardsPlayed = true;
            this.updateBottomCards();
        }

        // 检查是否是炸弹，如果是则倍数翻倍
        const analysis = CardAnalyzer.analyze(cards);
        if (analysis && (analysis.type === CardType.BOMB || analysis.type === CardType.ROCKET)) {
            this.multiplier *= 2;
        }

        // 显示出的牌
        this.showPlayedCards(playerIndex, cards);
        // 显示操作提示
        this.showPlayerAction(playerIndex, '出牌');

        // 移除出的牌的DOM元素
        const container = document.getElementById(`cards${playerIndex}`);
        cardIds.forEach(id => {
            const cardEl = container.querySelector(`[data-card-id="${id}"]`);
            if (cardEl) cardEl.remove();
        });

        // 更新牌数显示
        this.updateCardCount(playerIndex);

        // 检查是否胜利
        if (this.players[playerIndex].length === 0) {
            this.gameOver(playerIndex);
            return;
        }

        this.selectedCards = [];
        this.nextPlayer();
    }

    // 不出
    pass() {
        if (this.currentPlayer !== 0) return;
        if (this.lastPlayer === 0 || !this.lastPlayedCards) {
            this.showMessage('你必须出牌');
            return;
        }

        this.deselectAllCards();
        this.executePass(0);
    }

    // 执行不出
    executePass(playerIndex) {
        this.passCount++;
        this.showPlayedCards(playerIndex, null);
        // 显示操作提示
        this.showPlayerAction(playerIndex, '不出');

        // 如果连续两人不出，清空上家出的牌
        if (this.passCount >= 2) {
            this.lastPlayedCards = null;
            this.passCount = 0;
        }

        this.nextPlayer();
    }

    // 下一个玩家（逆时针：0→2→1→0）
    nextPlayer() {
        console.log('[Game] nextPlayer called, current:', this.currentPlayer);
        // 清除当前玩家的操作提示
        this.clearPlayerAction(this.currentPlayer);

        const nextPlayerMap = { 0: 2, 1: 0, 2: 1 };
        this.currentPlayer = nextPlayerMap[this.currentPlayer];
        console.log('[Game] nextPlayer set to:', this.currentPlayer);

        this.updateUI();
        this.updateButtons('playing');
        // 更新状态显示轮到谁出牌
        this.updateStatus('');

        if (this.currentPlayer !== 0) {
            console.log('[Game] AI turn, will play in 1.5s');
            setTimeout(() => this.aiPlay(), 1500);
        }
    }

    // 显示玩家操作
    showPlayerAction(playerIndex, action) {
        const actionEl = document.getElementById(`action${playerIndex}`);
        if (actionEl) {
            actionEl.textContent = action;
            actionEl.style.display = 'block';
        }
    }

    // 清除玩家操作
    clearPlayerAction(playerIndex) {
        const actionEl = document.getElementById(`action${playerIndex}`);
        if (actionEl) {
            actionEl.style.display = 'none';
        }
    }

    // 设置持久徽章（叫地主/加倍）
    setPlayerBadge(playerIndex, text, type) {
        const el = document.getElementById(`badge${playerIndex}`);
        if (!el) return;
        el.textContent = text;
        el.className = 'player-badge';
        if (type) el.classList.add(`badge-${type}`);
    }

    // 清除所有徽章
    clearAllBadges() {
        for (let i = 0; i < 3; i++) {
            const el = document.getElementById(`badge${i}`);
            if (el) { el.textContent = ''; el.className = 'player-badge'; }
        }
    }

    // AI出牌
    aiPlay() {
        console.log('[Game] aiPlay called, currentPlayer:', this.currentPlayer);
        const ai = new AI(
            this.players[this.currentPlayer],
            this.lastPlayedCards,
            this.lastPlayer === this.currentPlayer,
            this.currentPlayer,
            this.lastPlayer,
            this.landlord,
            this.players,
            this.passCount
        );
        const action = ai.decide();
        console.log('[Game] AI decided:', action.type, 'cards:', action.cards ? action.cards.length : 0);

        if (action.type === 'play') {
            // 检查是否是炸弹，如果是则倍数翻倍
            const analysis = CardAnalyzer.analyze(action.cards);
            if (analysis && (analysis.type === CardType.BOMB || analysis.type === CardType.ROCKET)) {
                this.multiplier *= 2;
            }
            this.executePlay(this.currentPlayer, action.cards);
        } else {
            this.executePass(this.currentPlayer);
        }
    }

    // 提示
    hint() {
        if (this.currentPlayer !== 0) return;

        // 清除之前的选择
        this.selectedCards.forEach(card => card.selected = false);
        this.selectedCards = [];

        const ai = new AI(this.players[0], this.lastPlayedCards, this.lastPlayer === 0, 0, this.lastPlayer, this.landlord, this.players, this.passCount);
        const action = ai.decide();

        if (action.type === 'play') {
            action.cards.forEach(card => {
                card.selected = true;
                this.selectedCards.push(card);
            });
            this.updateCardSelection();
        } else {
            // 没有能出的牌
            if (this.lastPlayedCards && this.lastPlayer !== 0) {
                this.showMessage('没有大于上家的牌，请选择不出');
            } else {
                this.showMessage('请选择要出的牌');
            }
        }
    }

    // 显示出的牌
    showPlayedCards(playerIndex, cards) {
        console.log(`[Game] showPlayedCards: playerIndex=${playerIndex}, cards=${cards ? cards.length : 0}`);
        const area = document.getElementById(`played${playerIndex}`);
        console.log(`[Game] found area:`, area);

        // 清空当前玩家的出牌区（保留其他玩家的）
        area.innerHTML = '';

        if (cards) {
            cards.forEach(card => {
                const cardEl = card.createHTML();
                cardEl.style.cursor = 'default';
                area.appendChild(cardEl);
            });
            console.log(`[Game] added ${cards.length} cards to played${playerIndex}`);
        } else {
            const hint = document.createElement('div');
            hint.className = 'play-hint';
            hint.textContent = '不出';
            area.appendChild(hint);
        }
    }

    // 更新UI
    updateUI(forceRefresh = false) {
        // 更新玩家手牌
        for (let i = 0; i < 3; i++) {
            this.updatePlayerCards(i, forceRefresh);
            this.updateCardCount(i);
            this.updateRole(i);
        }

        // 更新底牌
        this.updateBottomCards();

        // 高亮当前玩家
        this.highlightCurrentPlayer();
    }

    // 更新玩家手牌显示
    updatePlayerCards(playerIndex, forceRefresh = false) {
        const container = document.getElementById(`cards${playerIndex}`);

        // 如果强制刷新或容器为空，完全重新渲染
        if (forceRefresh || container.children.length === 0) {
            container.innerHTML = '';
            this.players[playerIndex].forEach(card => {
                const cardEl = card.createHTML(playerIndex !== 0);
                cardEl.dataset.cardId = card.id;
                // 电脑玩家的牌不需要动画效果
                if (playerIndex !== 0) {
                    cardEl.style.animation = 'none';
                }
                container.appendChild(cardEl);
            });
            return;
        }

        // 否则使用增量更新，避免闪烁
        const existingCardIds = Array.from(container.querySelectorAll('.card')).map(el => parseInt(el.dataset.cardId));
        const currentCardIds = this.players[playerIndex].map(c => c.id);

        // 移除不存在的牌
        existingCardIds.forEach(id => {
            if (!currentCardIds.includes(id)) {
                const cardEl = container.querySelector(`[data-card-id="${id}"]`);
                if (cardEl) cardEl.remove();
            }
        });

        // 添加新牌
        currentCardIds.forEach(id => {
            if (!existingCardIds.includes(id)) {
                const card = this.players[playerIndex].find(c => c.id === id);
                if (card) {
                    const cardEl = card.createHTML(playerIndex !== 0);
                    cardEl.dataset.cardId = card.id;
                    // 电脑玩家的牌不需要动画效果
                    if (playerIndex !== 0) {
                        cardEl.style.animation = 'none';
                    }
                    container.appendChild(cardEl);
                }
            }
        });
    }

    // 切换牌的选中状态
    toggleCardSelection(card) {
        if (this.currentPlayer !== 0) return;

        card.selected = !card.selected;

        if (card.selected) {
            this.selectedCards.push(card);
        } else {
            const index = this.selectedCards.findIndex(c => c === card);
            if (index !== -1) {
                this.selectedCards.splice(index, 1);
            }
        }

        // 只更新选中状态，不重新创建DOM
        this.updateCardSelection();
    }

    // 更新牌的选中状态显示
    updateCardSelection() {
        const container = document.getElementById('cards0');
        const cardEls = container.querySelectorAll('.card');

        cardEls.forEach(cardEl => {
            const cardId = parseInt(cardEl.dataset.cardId);
            const card = this.players[0].find(c => c.id === cardId);
            if (card) {
                if (card.selected) {
                    cardEl.classList.add('selected');
                } else {
                    cardEl.classList.remove('selected');
                }
            }
        });
    }

    // 取消所有选中的牌
    deselectAllCards() {
        this.selectedCards.forEach(card => card.selected = false);
        this.selectedCards = [];
        this.updateCardSelection();
    }

    // 更新剩余牌数
    updateCardCount(playerIndex) {
        document.getElementById(`count${playerIndex}`).textContent = this.players[playerIndex].length;
    }

    // 更新角色显示
    updateRole(playerIndex) {
        const roleEl = document.getElementById(`role${playerIndex}`);
        if (playerIndex === this.landlord) {
            roleEl.textContent = '👑 地主';
            roleEl.style.color = '#ffd700';
        } else {
            roleEl.textContent = '👨‍🌾 农民';
            roleEl.style.color = '#4caf50';
        }
    }

    // 更新底牌显示
    updateBottomCards() {
        const container = document.getElementById('bottomCards');
        container.innerHTML = '';

        if (this.gameState === 'playing' || this.gameState === 'ended') {
            this.bottomCards.forEach(card => {
                const cardEl = card.createHTML();
                cardEl.style.cursor = 'default';
                // 只有底牌已打出时才置灰显示
                if (this.bottomCardsPlayed) {
                    cardEl.style.opacity = '0.5';
                    cardEl.style.filter = 'grayscale(100%)';
                }
                container.appendChild(cardEl);
            });
        } else {
            // 显示背面
            for (let i = 0; i < 3; i++) {
                const cardEl = document.createElement('div');
                cardEl.className = 'card back';
                container.appendChild(cardEl);
            }
        }
    }

    // 高亮当前玩家（发光边框），其余稍暗
    highlightCurrentPlayer() {
        for (let i = 0; i < 3; i++) {
            const areaEl = document.getElementById(`area${i}`);
            const infoEl = document.getElementById(`info${i}`);
            if (areaEl) areaEl.style.opacity = i === this.currentPlayer ? '1' : '0.65';
            if (infoEl) {
                if (i === this.currentPlayer) infoEl.classList.add('active');
                else infoEl.classList.remove('active');
            }
        }
    }

    // 更新状态显示
    updateStatus(message) {
        const statusEl = document.getElementById('gameStatus');
        let displayMessage = message;

        // 在游戏进行中，显示轮到谁出牌
        if (this.gameState === 'playing') {
            const playerName = this.currentPlayer === 0 ? '你' : `电脑${this.currentPlayer}`;
            displayMessage = `轮到${playerName}出牌`;
            if (this.multiplier > 1) {
                displayMessage += ` (倍数: ${this.multiplier})`;
            }
        } else if ((this.gameState === 'calling') && this.multiplier > 1) {
            // 叫地主阶段显示倍数
            displayMessage = message + ` (倍数: ${this.multiplier})`;
        }

        statusEl.textContent = displayMessage;
    }

    // 更新按钮状态
    updateButtons(phase) {
        const buttons = {
            btnCall: false,
            btnNotCall: false,
            btnDouble: false,
            btnPlay: false,
            btnPass: false,
            btnHint: false
        };

        if (phase === 'calling') {
            if (this.currentPlayer === 0) {
                if (this.callingPlayer === -1) {
                    // 还没人叫地主，可以叫地主或不叫
                    buttons.btnCall = true;
                    buttons.btnNotCall = true;
                } else {
                    // 已经有人叫地主了，只能加倍或不叫
                    // 只有没放弃过才能加倍
                    if (!this.hasPassed[0]) {
                        buttons.btnDouble = true;
                    }
                    buttons.btnNotCall = true;
                }
            }
        } else if (phase === 'playing') {
            // 只有轮到玩家时才显示出牌按钮
            if (this.currentPlayer === 0) {
                buttons.btnPlay = true;
                buttons.btnPass = this.lastPlayedCards !== null && this.lastPlayer !== 0;
                buttons.btnHint = true;
            }
        }

        Object.keys(buttons).forEach(id => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.disabled = !buttons[id];
                btn.style.display = buttons[id] ? 'inline-block' : 'none';
            }
        });
    }

    // 显示消息
    showMessage(message) {
        this.updateStatus(message);
        setTimeout(() => {
            if (this.gameState === 'playing') {
                this.updateStatus('游戏进行中');
            }
        }, 2000);
    }

    // 游戏结束
    gameOver(winner) {
        this.gameState = 'ended';

        const isLandlordWin = winner === this.landlord;
        // 玩家获胜的条件：地主获胜且玩家是地主，或者农民获胜且玩家是农民
        const playerWin = (isLandlordWin && this.landlord === 0) ||
                         (!isLandlordWin && this.landlord !== 0);

        // 计算本局积分：基础分100分 × 倍数
        const baseScore = 100;
        this.score = playerWin ? baseScore * this.multiplier : -baseScore * this.multiplier;
        this.totalScore += this.score;
        this.saveTotalScore();

        const title = document.getElementById('gameOverTitle');
        const message = document.getElementById('gameOverMessage');
        const currentScoreEl = document.getElementById('currentScore');
        const totalScoreEl = document.getElementById('totalScore');

        if (playerWin) {
            title.textContent = '🎉 恭喜获胜！';
            message.textContent = `${isLandlordWin ? '地主' : '农民'}获胜！最终倍数：${this.multiplier}`;
            currentScoreEl.textContent = `+${this.score}`;
            currentScoreEl.style.color = '#4caf50';
        } else {
            title.textContent = '😢 很遗憾';
            message.textContent = `${isLandlordWin ? '地主' : '农民'}获胜！最终倍数：${this.multiplier}`;
            currentScoreEl.textContent = this.score;
            currentScoreEl.style.color = '#e74c3c';
        }

        totalScoreEl.textContent = this.totalScore;
        totalScoreEl.style.color = this.totalScore >= 0 ? '#ffd700' : '#e74c3c';

        document.getElementById('gameOverModal').style.display = 'flex';
    }

    // 重新开始
    restart() {
        document.getElementById('gameOverModal').style.display = 'none';

        // 清空出牌区
        for (let i = 0; i < 3; i++) {
            document.getElementById(`played${i}`).innerHTML = '';
        }

        // 清空操作提示
        for (let i = 0; i < 3; i++) {
            this.clearPlayerAction(i);
        }

        this.bottomCardsPlayed = false;
        this.start();
    }
}