// 扑克牌类
class Card {
    constructor(suit, rank, value) {
        this.suit = suit; // 花色: 'spades', 'hearts', 'diamonds', 'clubs', 'joker'
        this.rank = rank; // 点数: 3-10, J, Q, K, A, 2, joker-small, joker-big
        this.value = value; // 比较值: 3=3, ..., A=14, 2=15, 小王=16, 大王=17
        this.selected = false;
        this.id = Card.generateId();
    }

    // 生成唯一ID
    static generateId() {
        if (!Card.idCounter) Card.idCounter = 0;
        return Card.idCounter++;
    }

    // 获取牌的显示符号
    getDisplaySymbol() {
        const symbols = {
            'spades': '♠',
            'hearts': '♥',
            'diamonds': '♦',
            'clubs': '♣'
        };
        return symbols[this.suit] || '';
    }

    // 获取牌的显示文字
    getDisplayRank() {
        const ranks = {
            'joker-small': '小王',
            'joker-big': '大王'
        };
        return ranks[this.rank] || this.rank;
    }

    // 判断是否为红色牌
    isRed() {
        return this.suit === 'hearts' || this.suit === 'diamonds';
    }

    // 判断是否为大小王
    isJoker() {
        return this.suit === 'joker';
    }

    // 创建HTML元素
    createHTML(showBack = false) {
        const card = document.createElement('div');
        card.className = 'card';

        if (showBack) {
            card.classList.add('back');
            return card;
        }

        if (this.isJoker()) {
            if (this.rank === 'joker-small') {
                card.classList.add('joker-small');
            } else {
                card.classList.add('joker-big');
            }
        } else {
            if (this.isRed()) {
                card.classList.add('red');
            } else {
                card.classList.add('black');
            }
        }

        if (this.selected) {
            card.classList.add('selected');
        }

        const cornerTop = document.createElement('div');
        cornerTop.className = 'card-corner';
        cornerTop.textContent = this.getDisplaySymbol() + this.getDisplayRank();

        const center = document.createElement('div');
        center.className = 'card-center';
        center.textContent = this.getDisplaySymbol() || this.getDisplayRank();

        const cornerBottom = document.createElement('div');
        cornerBottom.className = 'card-corner bottom';
        cornerBottom.textContent = this.getDisplaySymbol() + this.getDisplayRank();

        card.appendChild(cornerTop);
        card.appendChild(center);
        card.appendChild(cornerBottom);

        return card;
    }
}

// 牌堆类
class Deck {
    constructor() {
        this.cards = [];
        this.init();
    }

    // 初始化一副牌
    init() {
        this.cards = [];
        const suits = ['spades', 'hearts', 'diamonds', 'clubs'];
        const ranks = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
        const values = {
            '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
            'J': 11, 'Q': 12, 'K': 13, 'A': 14, '2': 15
        };

        // 创建普通牌
        for (let suit of suits) {
            for (let rank of ranks) {
                this.cards.push(new Card(suit, rank, values[rank]));
            }
        }

        // 添加大小王
        this.cards.push(new Card('joker', 'joker-small', 16));
        this.cards.push(new Card('joker', 'joker-big', 17));
    }

    // 洗牌
    shuffle() {
        for (let i = this.cards.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.cards[i], this.cards[j]] = [this.cards[j], this.cards[i]];
        }
    }

    // 发牌
    deal(playerCount) {
        const hands = [];
        for (let i = 0; i < playerCount; i++) {
            hands.push([]);
        }

        // 每个玩家17张牌
        for (let i = 0; i < 17 * playerCount; i++) {
            hands[i % playerCount].push(this.cards[i]);
        }

        // 剩余3张作为底牌
        const bottomCards = this.cards.slice(17 * playerCount);

        // 排序每个玩家的手牌
        hands.forEach(hand => {
            hand.sort((a, b) => b.value - a.value);
        });

        return { hands, bottomCards };
    }

    // 获取牌的字符串表示
    static cardToString(card) {
        if (card.isJoker()) {
            return card.rank === 'joker-small' ? 'S' : 'B';
        }
        return card.value;
    }
}

// 牌型枚举
const CardType = {
    SINGLE: 'single',           // 单张
    PAIR: 'pair',               // 对子
    TRIPLE: 'triple',           // 三张
    TRIPLE_WITH_ONE: 'triple_with_one',     // 三带一
    TRIPLE_WITH_PAIR: 'triple_with_pair',   // 三带二
    STRAIGHT: 'straight',       // 顺子
    PAIR_STRAIGHT: 'pair_straight',         // 连对
    PLANE: 'plane',             // 飞机
    PLANE_WITH_SINGLE: 'plane_with_single', // 飞机带单
    PLANE_WITH_PAIR: 'plane_with_pair',     // 飞机带对
    FOUR_WITH_TWO: 'four_with_two',         // 四带二
    BOMB: 'bomb',               // 炸弹
    ROCKET: 'rocket'            // 王炸
};

// 牌型分析器
class CardAnalyzer {
    // 分析牌型
    static analyze(cards) {
        if (cards.length === 0) return null;

        const sorted = [...cards].sort((a, b) => a.value - b.value);
        const values = sorted.map(c => c.value);
        const counts = {};

        // 统计每个点数的数量
        values.forEach(v => {
            counts[v] = (counts[v] || 0) + 1;
        });

        const countValues = Object.values(counts).sort((a, b) => b - a);
        const uniqueValues = Object.keys(counts).map(Number).sort((a, b) => a - b);

        // 王炸
        if (cards.length === 2 && values.includes(16) && values.includes(17)) {
            return { type: CardType.ROCKET, value: 17, length: 2 };
        }

        // 炸弹
        if (cards.length === 4 && countValues[0] === 4) {
            return { type: CardType.BOMB, value: values[0], length: 4 };
        }

        // 单张
        if (cards.length === 1) {
            return { type: CardType.SINGLE, value: values[0], length: 1 };
        }

        // 对子
        if (cards.length === 2 && countValues[0] === 2) {
            return { type: CardType.PAIR, value: values[0], length: 2 };
        }

        // 三张
        if (cards.length === 3 && countValues[0] === 3) {
            return { type: CardType.TRIPLE, value: values[0], length: 3 };
        }

        // 三带一
        if (cards.length === 4 && countValues[0] === 3) {
            const tripleValue = Object.keys(counts).find(k => counts[k] === 3);
            return { type: CardType.TRIPLE_WITH_ONE, value: Number(tripleValue), length: 4 };
        }

        // 三带二
        if (cards.length === 5 && countValues[0] === 3 && countValues[1] === 2) {
            const tripleValue = Object.keys(counts).find(k => counts[k] === 3);
            return { type: CardType.TRIPLE_WITH_PAIR, value: Number(tripleValue), length: 5 };
        }

        // 顺子 (至少5张，不能包含2和王)
        if (cards.length >= 5 && countValues.every(c => c === 1) &&
            !values.includes(15) && !values.includes(16) && !values.includes(17)) {
            if (this.isConsecutive(uniqueValues)) {
                return { type: CardType.STRAIGHT, value: Math.max(...values), length: cards.length };
            }
        }

        // 连对 (至少3对，不能包含2和王)
        if (cards.length >= 6 && cards.length % 2 === 0 &&
            countValues.every(c => c === 2) &&
            !values.includes(15) && !values.includes(16) && !values.includes(17)) {
            if (this.isConsecutive(uniqueValues)) {
                return { type: CardType.PAIR_STRAIGHT, value: Math.max(...values), length: cards.length };
            }
        }

        // 飞机不带
        if (cards.length >= 6 && cards.length % 3 === 0 &&
            countValues.every(c => c === 3) &&
            !values.includes(15) && !values.includes(16) && !values.includes(17)) {
            if (this.isConsecutive(uniqueValues)) {
                return { type: CardType.PLANE, value: Math.max(...values), length: cards.length };
            }
        }

        // 飞机带单
        const tripleCount = countValues.filter(c => c === 3).length;
        const singleCount = countValues.filter(c => c === 1).length;
        if (tripleCount >= 2 && tripleCount === singleCount &&
            !values.includes(15) && !values.includes(16) && !values.includes(17)) {
            const tripleValues = Object.keys(counts)
                .filter(k => counts[k] === 3)
                .map(Number)
                .sort((a, b) => a - b);
            if (this.isConsecutive(tripleValues)) {
                return { type: CardType.PLANE_WITH_SINGLE, value: Math.max(...tripleValues), length: cards.length };
            }
        }

        // 飞机带对
        const pairCount = countValues.filter(c => c === 2).length;
        if (tripleCount >= 2 && tripleCount === pairCount &&
            !values.includes(15) && !values.includes(16) && !values.includes(17)) {
            const tripleValues = Object.keys(counts)
                .filter(k => counts[k] === 3)
                .map(Number)
                .sort((a, b) => a - b);
            if (this.isConsecutive(tripleValues)) {
                return { type: CardType.PLANE_WITH_PAIR, value: Math.max(...tripleValues), length: cards.length };
            }
        }

        // 四带二
        if (cards.length === 6 && countValues[0] === 4) {
            const quadValue = Object.keys(counts).find(k => counts[k] === 4);
            return { type: CardType.FOUR_WITH_TWO, value: Number(quadValue), length: 6 };
        }

        return null;
    }

    // 判断是否为连续数字
    static isConsecutive(values) {
        if (values.length < 2) return true;
        for (let i = 1; i < values.length; i++) {
            if (values[i] - values[i-1] !== 1) return false;
        }
        return true;
    }

    // 判断能否管上
    static canBeat(newCards, lastCards) {
        const newAnalysis = this.analyze(newCards);
        const lastAnalysis = this.analyze(lastCards);

        if (!newAnalysis || !lastAnalysis) return false;

        // 王炸最大
        if (newAnalysis.type === CardType.ROCKET) return true;
        if (lastAnalysis.type === CardType.ROCKET) return false;

        // 炸弹可以管非炸弹
        if (newAnalysis.type === CardType.BOMB && lastAnalysis.type !== CardType.BOMB) return true;
        if (lastAnalysis.type === CardType.BOMB && newAnalysis.type !== CardType.BOMB) return false;

        // 同类型比较
        if (newAnalysis.type === lastAnalysis.type && newAnalysis.length === lastAnalysis.length) {
            return newAnalysis.value > lastAnalysis.value;
        }

        return false;
    }
}