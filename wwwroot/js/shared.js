// ========== УТИЛИТЫ ==========
export const $ = s => document.querySelector(s);

export const escapeHtml = s => String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');

export const plural = (n, one, few, many) => {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
    return many;
};

// Всплывающие уведомления (Toast)
export function showToast(message, type = 'error') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('toast-hide');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ========== ГЛОБАЛЬНОЕ СОСТОЯНИЕ (внутри модуля) ==========
export const chatState = {
    chats: [],
    activeChatId: null,
    user: null
};

// Хук для специфики ролей (устанавливается из chatS.js или chatT.js)
let onChatSelectedHook = null;
export function setOnChatSelected(hook) {
    onChatSelectedHook = hook;
}

// ========== ОБЕРТКА API ==========
export async function apiFetch(url, options) {
    try {
        const res = await fetch(url, options);
        if (res.status === 401 || res.status === 403) {
            localStorage.removeItem('currentUser');
            localStorage.removeItem('activeChatId');
            location.href = 'index.html';
            throw new Error('Unauthorized');
        }
        return res;
    } catch (error) {
        if (error.message !== 'Unauthorized') {
            showToast('Ошибка соединения с сервером', 'error');
        }
        throw error;
    }
}

// ========== РЕНДЕР СПИСКА ЧАТОВ ==========
export function renderChatList(filter) {
    const chatListEl = $('#chatList');
    if (!chatListEl) return;

    const { chats, activeChatId } = chatState;
    const q = (filter || '').toLowerCase();
    const list = chats.filter(c => !q || c.title.toLowerCase().includes(q));
    chatListEl.innerHTML = '';
    if (!list.length) {
        chatListEl.innerHTML =
            '<div class="text-center text-text-muted text-sm py-8 px-4 select-none">' +
            '<i class="ph ph-chats-circle text-3xl block mb-2 opacity-50"></i>' +
            '<div>Нет чатов</div></div>';
        return;
    }
    const template = document.getElementById('tmpl-chat-item');
    const fragment = document.createDocumentFragment();
    list.forEach(c => {
        // Клонируем шаблон
        const clone = template.content.cloneNode(true);
        const item = clone.querySelector('.chat-item');
        
        if (c.idChat === activeChatId) {
            item.classList.add('chat-item-active', 'bg-[#eef2ff]');
        }
        clone.querySelector('.chat-name').textContent = c.title;
        clone.querySelector('.chat-last').textContent = c.membersCount + ' ' +
            plural(c.membersCount, 'участник', 'участника', 'участников') +
            (c.isOpen ? '' : ' • закрыт');

        item.addEventListener('click', () => selectChat(c.idChat));
        fragment.appendChild(clone);
    });
    chatListEl.appendChild(fragment);
}

// ========== ВЫБОР ЧАТА ==========
export async function selectChat(id) {
    const { chats } = chatState;
    const chat = chats.find(c => c.idChat === id);
    if (!chat) return;
    
    chatState.activeChatId = id;
    localStorage.setItem('activeChatId', String(id));

    $('#chatTitle').textContent = chat.title;
    $('#chatSubtitle').textContent = chat.membersCount + ' ' +
        plural(chat.membersCount,'участник','участника','участников') +
        (chat.isOpen ? '' : ' • студентам писать нельзя');

    $('#chatActions').classList.remove('hidden');
    $('#chatActions').classList.add('flex');
    $('#chatFooterEmpty').classList.add('hidden');
    $('#chatFooterEmpty').classList.remove('flex');

    renderChatList($('#search').value);
    await loadMessages(id);

    if (onChatSelectedHook) {
        onChatSelectedHook(chat);
    }
}

// ========== ОЧИСТКА АКТИВНОГО ЧАТА ==========
export function clearActiveChat() {
    chatState.activeChatId = null;
    $('#chatTitle').textContent = '—';
    $('#chatSubtitle').textContent = '';
    $('#chatActions').classList.add('hidden');
    $('#chatActions').classList.remove('flex');
    $('#chatFooter').classList.add('hidden');
    $('#chatFooter').classList.remove('flex');
    $('#chatFooterLocked')?.classList.add('hidden');
    $('#chatFooterLocked')?.classList.remove('flex');
    $('#chatFooterEmpty').classList.remove('hidden');
    $('#chatFooterEmpty').classList.add('flex');
    $('#messagesArea').innerHTML =
        '<div class="flex-1 flex flex-col items-center justify-center text-text-muted select-none gap-2">' +
        '<i class="ph ph-chats-circle text-5xl opacity-40"></i>' +
        '<div class="text-base">Выберите или создайте чат</div></div>';
}

// ========== ЗАГРУЗКА СООБЩЕНИЙ ==========
export async function loadMessages(chatId) {
    const messagesAreaEl = $('#messagesArea');
    let msgs = [];
    try {
        const res = await apiFetch(`/api/chats/${chatId}/messages`);
        msgs = await res.json();
    } catch (e) { return; }
    
    // Если чат пустой
    if (!msgs || !msgs.length) {
        messagesAreaEl.innerHTML =
            '<div class="flex-1 flex flex-col items-center justify-center text-text-muted select-none gap-2">' +
            '<i class="ph ph-chat-circle-dots text-5xl opacity-40"></i>' +
            '<div class="text-base">Чат пока пустой</div></div>';
        return;
    }
    
    const currentChatId = messagesAreaEl.dataset.chatId;
    const isSameChat = String(chatId) === currentChatId;
    
    if (!isSameChat) {
        messagesAreaEl.innerHTML = '';
        messagesAreaEl.dataset.chatId = String(chatId);
        messagesAreaEl.dataset.msgCount = '0';
    }

    const currentCount = parseInt(messagesAreaEl.dataset.msgCount || '0', 10);
    
    if (isSameChat && msgs.length === currentCount) {
        return;
    }
    const messagesToRender = isSameChat ? msgs.slice(currentCount) : msgs;
    
    if (!messagesToRender.length) return;

    const user = chatState.user;
    const fragment = document.createDocumentFragment();
    const tmplOwn = document.getElementById('tmpl-message-own');
    const tmplOther = document.getElementById('tmpl-message-other');
    messagesToRender.forEach(m => {
        const isOwn = m.idUser === user.idUser;
        const template = isOwn ? tmplOwn : tmplOther;
        
        const clone = template.content.cloneNode(true);
        const msgWrap = clone.querySelector('.message-item');
        
        msgWrap.dataset.id = m.idMessage;
        msgWrap.dataset.userid = m.idUser;
        msgWrap.dataset.text = m.info;

        if (isOwn) {
            clone.querySelector('.bubble-text').textContent = m.info;
        } else {
            clone.querySelector('.text-text-muted').textContent = m.authorName || 'Пользователь';
            clone.querySelector('.bubble-text').textContent = m.info;
        }
        fragment.appendChild(clone);
    });
    messagesAreaEl.appendChild(fragment);
    messagesAreaEl.dataset.msgCount = String(msgs.length);
    messagesAreaEl.scrollTop = messagesAreaEl.scrollHeight;
}

export async function sendMessage() {
    const messageInput = $('#message');
    const text = messageInput.value.trim();
    const { activeChatId, user } = chatState;
    if (!text || !activeChatId) return;
    
    // В РЕЖИМЕ РЕДАКТИРОВАНИЯ
    if (editingMessageId) {
        const msgEl = document.querySelector(`.message-item[data-id="${editingMessageId}"] .bubble-text`);
        if (msgEl) {
            msgEl.textContent = text;
            msgEl.closest('.message-item').dataset.text = text; 
        }
        
        editingMessageId = null;
        messageInput.value = '';
        messageInput.style.height = 'auto';
        $('#editBanner').classList.add('hidden');
        
        showToast('Сообщение изменено (демо-режим)', 'info');
        return;
    }
    
    // ОБЫЧНАЯ ОТПРАВКА
    try {
        const res = await apiFetch('/api/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idChat: activeChatId, idUser: user.idUser, info: text })
        });
        if (res.ok) {
            messageInput.value = '';
            messageInput.style.height = 'auto';
            await loadMessages(activeChatId);
        } else {
            showToast('Не удалось отправить сообщение');
        }
    } catch (e) {}
}

// ========== ЗАГЛУШКИ ==========
export const handleAttachFile = () => showToast('Загрузка файлов в разработке', 'info');
export const handleVoiceMessage = () => showToast('Голосовые сообщения в разработке', 'info');
export const handleVideoCall = () => showToast('Видеозвонки в разработке', 'info');
export const handleAttachImage = () => { showToast('Отправка изображений в разработке', 'info'); closeAttachMenu(); };
export const handleAttachVideo = () => { showToast('Отправка видео в разработке', 'info'); closeAttachMenu(); };
export const handleAttachDocument = () => { showToast('Отправка файлов в разработке', 'info'); closeAttachMenu(); };

const closeAttachMenu = () => {
    const menu = $('#attachMenu');
    if (menu) menu.classList.add('hidden');
};

// ========== ОБЩИЕ ОБРАБОТЧИКИ ==========
export function setupSharedChatHandlers() {
    const sendBtn = $('#sendBtn');
    const messageInput = $('#message');
    const searchInput = $('#search');
    const toggleSidebar = $('#toggleSidebar');
    const attachBtn = $('#attachBtn');
    const voiceBtn = $('#voiceBtn');
    const videoBtn = $('#videoBtn');
    const attachMenu = $('#attachMenu');
    const attachImageBtn = $('#attachImageBtn');
    const attachVideoBtn = $('#attachVideoBtn');
    const attachFileBtn = $('#attachFileBtn');

    if (sendBtn) sendBtn.addEventListener('click', sendMessage);
    
    if (messageInput) {
        messageInput.addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.shiftKey) { 
                e.preventDefault(); 
                sendMessage(); 
            }
        });
        messageInput.addEventListener('input', () => {
            messageInput.style.height = 'auto';
            messageInput.style.height = Math.min(messageInput.scrollHeight, 140) + 'px';
        });
    }
    
    if (searchInput) searchInput.addEventListener('input', e => renderChatList(e.target.value));
    
    if (toggleSidebar) {
        toggleSidebar.addEventListener('click', () => {
            const sb = $('#sidebar');
            sb.classList.toggle('sidebar-hidden');
            localStorage.setItem('sidebarHidden', sb.classList.contains('sidebar-hidden'));
        });
        if (localStorage.getItem('sidebarHidden') === 'true') $('#sidebar').classList.add('sidebar-hidden');
    }

    // --- ЛОГИКА МЕНЮ СКРЕПКИ ---
    if (attachBtn && attachMenu) {
        attachBtn.addEventListener('click', (e) => {
            e.stopPropagation(); 
            if (!attachMenu.classList.contains('hidden')) {
                attachMenu.classList.add('hidden');
                return;
            }
            const rect = attachBtn.getBoundingClientRect();
            attachMenu.style.bottom = (window.innerHeight - rect.top + 10) + 'px';
            attachMenu.style.left = rect.left + 'px';
            attachMenu.classList.remove('hidden');
        });
    }

    if (attachImageBtn) attachImageBtn.addEventListener('click', handleAttachImage);
    if (attachVideoBtn) attachVideoBtn.addEventListener('click', handleAttachVideo);
    if (attachFileBtn) attachFileBtn.addEventListener('click', handleAttachDocument);

    // Закрытие меню при клике в любое другое место
    document.addEventListener('click', (e) => {
        if (attachMenu && !attachMenu.classList.contains('hidden')) {
            // Если кликнули не по меню и не по кнопке открытия
            if (!attachMenu.contains(e.target) && e.target !== attachBtn) {
                attachMenu.classList.add('hidden');
            }
        }
    });

    if (voiceBtn) voiceBtn.addEventListener('click', handleVoiceMessage);
    if (videoBtn) videoBtn.addEventListener('click', handleVideoCall);

    const updateOnlineStatus = () => {
        const b = $('#offlineBanner');
        if (b) b.classList.toggle('visible', !navigator.onLine);
    };
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    updateOnlineStatus();

    document.querySelectorAll('a[href="index.html"]').forEach(a => {
        a.addEventListener('click', () => {
            localStorage.removeItem('currentUser');
            localStorage.removeItem('activeChatId');
            localStorage.removeItem('sidebarHidden');
        });
    });
}
// ========== КОНТЕКСТНОЕ МЕНЮ СООБЩЕНИЙ ==========
let activeContextMsg = null;
let editingMessageId = null; // Храним ID сообщения, которое редактируем

document.addEventListener('contextmenu', (e) => {
    const msgItem = e.target.closest('.message-item');
    if (!msgItem) return;

    e.preventDefault(); 
    e.stopPropagation();

    activeContextMsg = {
        id: parseInt(msgItem.dataset.id),
        userId: parseInt(msgItem.dataset.userid),
        text: msgItem.dataset.text
    };

    const isOwn = activeContextMsg.userId === chatState.user.idUser;
    const isTeacher = chatState.user.role === 'teacher';

    const editBtn = $('#ctxEditBtn');
    const readBtn = $('#ctxReadBtn');
    const delBtn = $('#ctxDeleteBtn');
    const menu = $('#messageContextMenu');

    // Логика отображения кнопок
    editBtn.classList.toggle('hidden', !isOwn);
    readBtn.classList.toggle('hidden', !isOwn);
    delBtn.classList.toggle('hidden', !(isOwn || isTeacher));

    menu.classList.remove('hidden');
    
    // Позиционирование
    const menuWidth = 224;
    const menuHeight = 120;
    let x = e.clientX;
    let y = e.clientY;
    if (x + menuWidth > window.innerWidth) x -= menuWidth;
    if (y + menuHeight > window.innerHeight) y -= menuHeight;
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
});

document.addEventListener('click', () => {
    $('#messageContextMenu')?.classList.add('hidden');
});

// ========== ОБРАБОТЧИКИ ДЕЙСТВИЙ ==========
document.addEventListener('DOMContentLoaded', () => {
    const input = $('#message');

    // 1. РЕДАКТИРОВАНИЕ (Включает режим как в ТГ)
    $('#ctxEditBtn')?.addEventListener('click', () => {
        if (!activeContextMsg) return;
        
        editingMessageId = activeContextMsg.id;
        input.value = activeContextMsg.text;
        input.focus();
        
        input.setSelectionRange(input.value.length, input.value.length);
        
        $('#editBanner').classList.remove('hidden');
        $('#editBanner').classList.add('flex');
        $('#messageContextMenu').classList.add('hidden');
        
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 140) + 'px';
    });

    // Отмена редактирования
    $('#cancelEditBtn')?.addEventListener('click', () => {
        editingMessageId = null;
        input.value = '';
        input.style.height = 'auto';
        $('#editBanner').classList.add('hidden');
        $('#editBanner').classList.remove('flex');
    });

    // 2. КТО ПРОЧИТАЛ
    $('#ctxReadBtn')?.addEventListener('click', () => {
        if (!activeContextMsg) return;
        
        const modal = $('#readStatusModal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        
        $('#messageContextMenu').classList.add('hidden');
    });

    // 3. УДАЛЕНИЕ
    $('#ctxDeleteBtn')?.addEventListener('click', () => {
        if (!activeContextMsg) return;
        // Показываем модалку подтверждения
        const modal = $('#deleteMessageModal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        $('#messageContextMenu').classList.add('hidden');
    });

    // Отмена удаления
    $('#cancelDeleteBtn')?.addEventListener('click', () => {
        const modal = $('#deleteMessageModal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    });

    // Подтверждение удаления (Заглушка)
    $('#confirmDeleteBtn')?.addEventListener('click', () => {
        const modal = $('#deleteMessageModal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
        
        // Имитация удаления с экрана (удаляем DOM-элемент)
        const msgEl = document.querySelector(`.message-item[data-id="${activeContextMsg.id}"]`);
        if (msgEl) msgEl.remove();
        
        showToast('Сообщение удалено (демо-режим)', 'info');
    });
});

// ========== ИНИЦИАЛИЗАЦИЯ ==========
export async function initSharedChat(user) {
    chatState.user = user;
    try {
        const res = await apiFetch(`/api/users/${user.idUser}/chats`);
        chatState.chats = await res.json();
    } catch (e) { 
        chatState.chats = []; 
    }
    renderChatList();
    setupSharedChatHandlers();
}