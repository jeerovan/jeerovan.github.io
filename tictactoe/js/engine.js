const GameEngine = (() => {
    const WIN_COMBOS = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

    const checkWinner = (board) => {
        for (let i = 0; i < WIN_COMBOS.length; i++) {
            const [a, b, c] = WIN_COMBOS[i];
            if (board[a] && board[a] === board[b] && board[a] === board[c]) {
                return { winner: board[a], combo: WIN_COMBOS[i] };
            }
        }
        return board.includes(null) ? null : { draw: true };
    };

    const minimax = (board, depth, isMax) => {
        const result = checkWinner(board);
        if (result && result.winner) return result.winner === 'O' ? 10 - depth : depth - 10;
        if (result && result.draw) return 0;

        let bestScore = isMax ? -Infinity : Infinity;
        for (let i = 0; i < 9; i++) {
            if (board[i] === null) {
                board[i] = isMax ? 'O' : 'X';
                const score = minimax(board, depth + 1, !isMax);
                board[i] = null;
                bestScore = isMax ? Math.max(score, bestScore) : Math.min(score, bestScore);
            }
        }
        return bestScore;
    };

    const getBestMove = (board) => {
        let bestScore = -Infinity;
        let move = -1;
        for (let i = 0; i < 9; i++) {
            if (board[i] === null) {
                board[i] = 'O';
                const score = minimax(board, 0, false); // Simple call for clarity
                board[i] = null;
                if (score > bestScore) {
                    bestScore = score;
                    move = i;
                }
            }
        }
        return move;
    };

    // To ensure this works correctly, we provide a wrapper that doesn't rely on globals
    const getBestMoveCorrected = (board) => {
        let bestScore = -Infinity;
        let m = -1;
        for(let i=0; i<9; i++) {
            if(board[i] === null) {
                board[i] = 'O';
                const s = minimax(board, 0, false);
                board[i] = null;
                if(s > bestScore) { bestScore = s; m = i; }
            }
        }
        return m;
    };

    return { checkWinner, getBestMove: getBestMoveCorrected };
})();