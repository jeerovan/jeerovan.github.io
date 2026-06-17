const app = (() => {
    // State
    let state = {
        mode: 'pvp',
        difficulty: 'hard',
        turn: 'X',
        board: Array(9).fill(null),
        scores: JSON.parse(localStorage.getItem('tictac_scores')) || { x: 0, o: 0, draws: 0 }
    };

    // DOM Elements
    const dom = {
        screens: document.querySelectorAll('.screen'),
        cells: document.querySelectorAll('.cell'),
        status: document.getElementById('gameStatus'),
        scoreX: document.getElementById('scoreX'),
        scoreO: document.getElementById('scoreO'),
        drawsCount: document.getElementById('drawsCount')
    };

    // Logic Functions
    const updateStats = () => {
        dom.scoreX.innerText = state.scores.x;
        dom.scoreO.innerText = state.scores.o;
        dom.drawsCount.innerText = state.scores.draws;
        localStorage.setItem('tictac_scores', JSON.stringify(state.scores));
    };

    const notify = (msg) => {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.innerText = msg;
        document.getElementById('toast-container').appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    };

    const initGame = () => {
        state.board = Array(9).fill(null);
        state.turn = 'X';
        dom.cells.forEach(c => {
            c.innerText = '';
            c.className = 'cell';
        });
        dom.status.innerText = "Player X's Turn";
        updateStats();
    };

    const handleMove = (index) => {
        if (state.board[index] || (state.mode === 'pve' && state.turn === 'O')) return;
        
        executeMove(index);
    };

    const executeMove = (index) => {
        state.board[index] = state.turn;
        dom.cells[index].innerText = state.turn;
        dom.cells[index].classList.add(state.turn.toLowerCase());
        AudioManager_proxy.play('move');

        const result = GameEngine.checkWinner(state.board);
        if (result) {
            if (result.winner) {
                dom.status.innerText = `Player ${result.winner} Wins!`;
                result.combo.forEach(i => dom.cells[i].classList.add('winning-cell'));
                AudioManager_proxy.play('win');
                if (result.winner === 'X') state.scores.x++; else state.scores.o++;
            } else {
                dom.status.innerText = "It's a Draw!";
                state.scores.draws++;
                AudioManager_proxy.play('move');
            }
            updateStats();
        } else {
            state.turn = state.turn === 'X' ? 'O' : 'X';
            dom.status.innerText = `Player ${state.turn}'s Turn`;
            if (state.mode === 'pve' && state.turn === 'O') {
                setTimeout(runAI, 600);
            }
        }
    };

    const runAI = () => {
        dom.status.innerText = "Thinking...";
        let move;
        if (state.difficulty === 'easy') {
            const avail = state.board.map((v, i) => v === null ? i : null).filter(x => x !== null);
            move = avail[Math.floor(Math.random() * avail.length)];
        } else if (state.difficulty === 'medium') {
            move = Math.random() > 0.3 ? GameEngine.getBestMove(state.board) : -1;
        } else {
            move = GameEngine.getBestMove(state.board);
        }

        if (move === -1) {
            const avail = state.board.map((v, i) => v === null ? i : null).filter(x => x !== null);
            move = avail[Math.floor(Math.random() * avail.length)];
        }
        executeMove(move);
    };

    // Bridge to the global scope for cross-file access if not using modules
    window.AudioManager_proxy = AudioManager; 

    const showScreen = (id) => {
        dom.screens.forEach(s => s.classList.remove('active-screen'));
        document.getElementById(id).classList.add('active-screen');
        AudioManager_proxy.play('click');
    };

    return {
        init: () => {
            dom.cells.forEach(c => {
                c.addEventListener('click', (e) => {
                    const idx = parseInt(e.target.dataset.index);
                    handleMove(idx);
                });
            });

            document.getElementById('themeBtn').addEventListener('click', () => {
                const body = document.body;
                const current = body.getAttribute('data-theme');
                body.setAttribute('data-theme', current === 'dark' ? 'light' : 'dark');
            });
        },
        setMode: (m) => { state.mode = m; initGame(); showScreen('gameScreen'); },
        showDifficulty: () => showScreen('difficultySelection'),
        setDifficulty: (d) => { state.mode = 'pve'; state.difficulty = d; initGame(); showScreen('gameScreen'); },
        resetRound: () => { initGame(); notify("New Round Started"); },
        showScreen,
    };
})();

window.onload = () => app.init();