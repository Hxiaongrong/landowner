// 创建全局游戏实例
let game;

// 游戏初始化
document.addEventListener('DOMContentLoaded', function() {
    // 创建游戏实例
    game = new Game();

    // 开始游戏
    game.start();

    // 绑定按钮事件
    document.getElementById('btnCall').addEventListener('click', () => game.callLandlord());
    document.getElementById('btnNotCall').addEventListener('click', () => game.notCallLandlord());
    document.getElementById('btnDouble').addEventListener('click', () => game.doubleLandlord());
    document.getElementById('btnPlay').addEventListener('click', () => game.playCards());
    document.getElementById('btnPass').addEventListener('click', () => game.pass());
    document.getElementById('btnHint').addEventListener('click', () => game.hint());
    document.getElementById('btnRestart').addEventListener('click', () => game.restart());

    // 点击桌布取消选牌
    document.addEventListener('click', function(e) {
        // 如果点击的不是牌、按钮等交互元素，则取消选牌
        if (!e.target.closest('.card') &&
            !e.target.closest('.btn') &&
            !e.target.closest('.action-buttons') &&
            !e.target.closest('.modal-content')) {
            if (game && game.gameState === 'playing' && game.currentPlayer === 0) {
                game.deselectAllCards();
            }
        }
    });

    // 添加键盘事件
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            if (game.gameState === 'calling') {
                game.callLandlord();
            } else if (game.gameState === 'playing' && game.currentPlayer === 0) {
                game.playCards();
            }
        } else if (e.key === 'Escape') {
            if (game.gameState === 'playing' && game.currentPlayer === 0) {
                game.pass();
            }
        } else if (e.key === 'h' || e.key === 'H') {
            if (game.gameState === 'playing' && game.currentPlayer === 0) {
                game.hint();
            }
        }
    });
});

// 导出游戏实例供调试使用
if (typeof window !== 'undefined') {
    window.game = game;
}