document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const role = params.get('role') || 'student';

    const titleEl = document.getElementById('role-title');
    let roleNameRu = 'студента';
    
    if (role === 'teacher') {
        roleNameRu = 'преподавателя';
        document.title = 'Вход в аккаунт преподавателя - СТАНКИН';
    } else if (role === 'admin') {
        roleNameRu = 'администратора';
        document.title = 'Вход в аккаунт администратора - СТАНКИН';
    } else {
        document.title = 'Вход в аккаунт студента - СТАНКИН';
    }

    if (titleEl) titleEl.textContent = roleNameRu;

    const form = document.getElementById('loginForm');
    const errEl = document.getElementById('loginError');

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const login = document.getElementById('login').value.trim();
        const password = document.getElementById('password').value.trim();

        errEl.classList.add('hidden');
        if (!login) {
            errEl.textContent = 'Введите логин.';
            errEl.classList.remove('hidden');
            return;
        }
        if (!/^[a-zA-Z0-9]{3,20}$/.test(login)) {
            errEl.textContent = 'Логин: 3-20 символов, только латиница и цифры.';
            errEl.classList.remove('hidden');
            return;
        }
        if (!password) {
            errEl.textContent = 'Введите пароль.';
            errEl.classList.remove('hidden');
            return;
        }
        
        try {
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ Login: login, Password: password, Role: role })
            });

            if (!res.ok) {
                errEl.textContent = 'Неверный логин, пароль или роль';
                errEl.classList.remove('hidden');
                return;
            }

            const user = await res.json();
            localStorage.setItem('currentUser', JSON.stringify(user));

            if (user.role === 'admin')        location.href = 'adminPan.html';
            else if (user.role === 'teacher') location.href = 'chatT.html';
            else                              location.href = 'chatS.html';

        } catch (err) {
            errEl.textContent = 'Ошибка соединения с сервером';
            errEl.classList.remove('hidden');
        }
    });
});