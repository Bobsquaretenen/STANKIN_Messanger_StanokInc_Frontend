import { VideoCallManager } from './videoCall.js';

document.addEventListener('DOMContentLoaded', async () => {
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

    const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
    if (!user) return;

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

    // ==========================  ЛОГИКА ПОСЕЩАЕМОСТИ  ==========================
    const studentBtn = document.getElementById('studentAttendanceBtn');
    const teacherBtn = document.getElementById('teacherAttendanceBtn');
    const attendanceModal = document.getElementById('attendanceModal');
    const tableBody = document.getElementById('attendanceTableBody');
    const storageKey = `attendance_${chatId}`;

    if (user.role === 'student') {
        studentBtn.classList.remove('hidden');
        
        studentBtn.addEventListener('click', () => {
            let attendance = JSON.parse(localStorage.getItem(storageKey) || '{}');
            const now = new Date();
            const timeStr = `${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')}:${now.getSeconds().toString().padStart(2,'0')}`;
            
            attendance[user.idUser] = {
                fullName: user.fullName || user.login,
                time: timeStr
            };
            localStorage.setItem(storageKey, JSON.stringify(attendance));
            
            studentBtn.disabled = true;
            studentBtn.className = "w-12 h-12 rounded-full bg-gray-800 flex items-center justify-center opacity-50 cursor-not-allowed";
            studentBtn.innerHTML = '<i class="ph ph-check-circle text-xl text-green-500"></i>';
            alert('Вы успешно отмечены!');
        });
    } 
    else if (user.role === 'teacher') {
        teacherBtn.classList.remove('hidden');
        
        teacherBtn.addEventListener('click', async () => {
            attendanceModal.classList.remove('hidden');
            attendanceModal.classList.add('flex');
            tableBody.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-gray-400">Загрузка данных...</td></tr>';

            try {
                const res = await fetch(`/api/chats/${chatId}/members`);
                const members = await res.json();
                const students = members.filter(m => m.role === 'student');

                const attendance = JSON.parse(localStorage.getItem(storageKey) || '{}');

                tableBody.innerHTML = '';
                
                if (students.length === 0) {
                    tableBody.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-gray-400">В чате нет студентов</td></tr>';
                    return;
                }

                students.forEach(student => {
                    const record = attendance[student.idUser];
                    const isPresent = !!record;

                    const tr = document.createElement('tr');
                    tr.className = 'border-b border-gray-800 last:border-0';
                    tr.innerHTML = `
                        <td class="p-4 font-medium text-white">${student.fullName || student.login}</td>
                        <td class="p-4 text-center">
                            ${isPresent 
                                ? '<span class="bg-green-500/20 text-green-400 px-3 py-1 rounded-full text-xs font-bold border border-green-500/30">Был(а)</span>' 
                                : '<span class="bg-red-500/20 text-red-400 px-3 py-1 rounded-full text-xs font-bold border border-red-500/30">Не был(а)</span>'}
                        </td>
                        <td class="p-4 text-right text-gray-400 font-mono">
                            ${isPresent ? record.time : '—'}
                        </td>
                    `;
                    tableBody.appendChild(tr);
                });

            } catch (e) {
                tableBody.innerHTML = '<tr><td colspan="3" class="p-4 text-center text-red-400">Ошибка загрузки данных</td></tr>';
            }
        });
    }

    window.closeAttendanceModal = () => {
        attendanceModal.classList.add('hidden');
        attendanceModal.classList.remove('flex');
    };

    window.addEventListener('beforeunload', () => {
        localStorage.removeItem(`call_active_${chatId}`);
        clearInterval(timerInterval);
        
        if (user.role === 'teacher') {
            localStorage.removeItem(storageKey);
        }
    });
});