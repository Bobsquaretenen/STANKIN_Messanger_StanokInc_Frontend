import * as Shared from './shared.js';

(function() {
    'use strict';

    const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
    if (!user)                    { location.href = 'index.html'; return; }
    if (user.role === 'teacher')  { location.href = 'chatT.html';    return; }
    if (user.role === 'admin')    { location.href = 'adminPan.html'; return; }

    // ========== ЛОГИКА КНОПКИ ЗВОНКА ДЛЯ СТУДЕНТА ==========
    const videoBtn = Shared.$('#videoBtn');
    
    function updateCallButtonState() {
        if (!videoBtn) return;
        const chatId = Shared.chatState.activeChatId;
        
        videoBtn.style.backgroundColor = '';
        videoBtn.style.color = '';
        videoBtn.style.borderColor = '';

        if (!chatId) {
            videoBtn.disabled = true;
            videoBtn.className = "w-[34px] h-[34px] rounded-full flex items-center justify-center text-xl bg-gray-200 text-gray-400 cursor-not-allowed pointer-events-none";
            return;
        }

        const isCallActive = localStorage.getItem(`call_active_${chatId}`) === 'true';
        
        if (isCallActive) {
            videoBtn.disabled = false;
            videoBtn.className = "w-[34px] h-[34px] rounded-full flex items-center justify-center cursor-pointer text-xl transition-colors duration-200 shadow-md";
            videoBtn.style.backgroundColor = '#22c55e';
            videoBtn.style.borderColor = '#16a34a';
            videoBtn.style.color = '#ffffff';
            videoBtn.innerHTML = '<i class="ph ph-video-camera"></i>';
            videoBtn.title = "Присоединиться к звонку";
        } else {
            videoBtn.disabled = true;
            videoBtn.className = "w-[34px] h-[34px] rounded-full flex items-center justify-center text-xl bg-gray-200 text-gray-400 cursor-not-allowed pointer-events-none";
            videoBtn.innerHTML = '<i class="ph ph-video-camera"></i>';
            videoBtn.title = "Преподаватель еще не начал звонок";
        }
    }

    window.addEventListener('storage', (e) => {
        if (e.key && e.key.startsWith('call_active_')) updateCallButtonState();
    });
    setInterval(updateCallButtonState, 2000);

    if (videoBtn) {
        videoBtn.addEventListener('click', () => {
            const chatId = Shared.chatState.activeChatId;
            if (chatId && localStorage.getItem(`call_active_${chatId}`) === 'true') {
                const chat = Shared.chatState.chats.find(c => c.idChat === chatId);
                if (chat) {
                    localStorage.setItem(`chat_title_${chatId}`, chat.title);
                }
                const title = chat ? encodeURIComponent(chat.title) : '';
                window.open(`call.html?chatId=${chatId}&title=${title}`, `call_tab_${chatId}`);
            }
        });
    }

    Shared.setOnChatSelected((chat) => {
        const footer = Shared.$('#chatFooter');
        const locked = Shared.$('#chatFooterLocked');
        if (chat.isOpen) {
            footer.classList.remove('hidden'); footer.classList.add('flex');
            locked.classList.add('hidden');    locked.classList.remove('flex');
        } else {
            footer.classList.add('hidden');    footer.classList.remove('flex');
            locked.classList.remove('hidden'); locked.classList.add('flex');
        }
        updateCallButtonState();
    });

    // ========== МОДАЛЬНОЕ ОКНО ИНФОРМАЦИИ ==========
    function openInfoModal() {
        const c = Shared.chatState.chats.find(x => x.idChat === Shared.chatState.activeChatId);
        if (!c) return;
        Shared.$('#modalChatName').textContent = c.title;
        Shared.$('#modalMembers').textContent  = c.membersCount;
        Shared.$('#modalAccess').textContent   = c.isOpen ? 'разрешена' : 'запрещена';
        Shared.$('#infoModal').classList.add('visible');
    }

    Shared.$('#infoBtn').addEventListener('click', openInfoModal);
    Shared.$('#chatInfoTrigger').addEventListener('click', openInfoModal);

    Shared.$('#closeModal').addEventListener('click',    () => Shared.$('#infoModal').classList.remove('visible'));
    Shared.$('#closeModalBtn').addEventListener('click', () => Shared.$('#infoModal').classList.remove('visible'));
    Shared.$('#infoModal').addEventListener('click', e => {
        if (e.target === Shared.$('#infoModal')) Shared.$('#infoModal').classList.remove('visible');
    });

    // ========== СТАРТ ==========
    (async function() {
        await Shared.initSharedChat(user);
        
        const saved = parseInt(localStorage.getItem('activeChatId') || '0', 10);
        if (saved && Shared.chatState.chats.some(c => c.idChat === saved)) {
            Shared.selectChat(saved);
        } else if (Shared.chatState.chats.length) {
            Shared.selectChat(Shared.chatState.chats[0].idChat);
        } else {
            Shared.clearActiveChat();
        }

        setInterval(() => {
            if (Shared.chatState.activeChatId) {
                Shared.loadMessages(Shared.chatState.activeChatId);
            }
        }, 5000);
    })();

})();