import { VideoCallManager } from './videoCall.js';

document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const chatId = urlParams.get('chatId');
    let chatTitle = urlParams.get('title');

    if (!chatTitle && chatId) {
        chatTitle = localStorage.getItem(`chat_title_${chatId}`);
    }

    if (!chatId) {
        alert('Ошибка: не передан ID чата');
        window.location.href = 'chatS.html';
        return;
    }

    const titleEl = document.getElementById('chatTitleDisplay');
    if (titleEl) {
        titleEl.textContent = chatTitle ? decodeURIComponent(chatTitle) : `Чат #${chatId}`;
    }

    let seconds = 0;
    const timerEl = document.getElementById('callTimer');
    
    const timerInterval = setInterval(() => {
        seconds++;
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = (seconds % 60).toString().padStart(2, '0');
        if (timerEl) timerEl.textContent = `${m}:${s}`;
    }, 1000);

    localStorage.setItem(`call_active_${chatId}`, 'true');

    const manager = new VideoCallManager();
    manager.startCall();

    window.addEventListener('beforeunload', () => {
        localStorage.removeItem(`call_active_${chatId}`);
        clearInterval(timerInterval);
    });
});